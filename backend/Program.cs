using System.Security.Cryptography;
using System.Text;
using backend.Data;
using backend.Models;
using backend.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Identity;
using Microsoft.IdentityModel.Tokens;
using Npgsql;

var builder = WebApplication.CreateBuilder(args);
var databaseUrl = builder.Configuration["DATABASE_URL"];
var connectionString = !string.IsNullOrWhiteSpace(databaseUrl)
    ? PostgresConnectionString(databaseUrl)
    : builder.Configuration.GetConnectionString("DefaultConnection");
if (string.IsNullOrWhiteSpace(connectionString))
    throw new InvalidOperationException("PostgreSQL bağlantısı gerekli. DATABASE_URL veya ConnectionStrings__DefaultConnection ayarlayın.");

builder.Services.AddDbContext<AppDbContext>(options => options.UseNpgsql(connectionString));
builder.Services.AddScoped<EnrollmentService>();
builder.Services.AddScoped<ExamPlanningService>();
builder.Services.AddScoped<AssistantService>();
builder.Services.AddScoped<PasswordHasher<User>>();
builder.Services.AddHttpClient("groq", client => client.Timeout = TimeSpan.FromSeconds(20));
builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();
builder.Services.AddHealthChecks();
var keyRingPath = Path.Combine(builder.Environment.ContentRootPath, ".data-protection");
Directory.CreateDirectory(keyRingPath);
builder.Services.AddDataProtection().PersistKeysToFileSystem(new DirectoryInfo(keyRingPath));

var jwtKey = builder.Configuration["Jwt:Key"];
if (string.IsNullOrWhiteSpace(jwtKey) && builder.Environment.IsDevelopment())
{
    var localSecrets = Path.Combine(builder.Environment.ContentRootPath, ".local-jwt-key");
    if (!File.Exists(localSecrets)) File.WriteAllText(localSecrets, Convert.ToBase64String(RandomNumberGenerator.GetBytes(48)));
    jwtKey = File.ReadAllText(localSecrets).Trim();
}
if (string.IsNullOrWhiteSpace(jwtKey) || Encoding.UTF8.GetByteCount(jwtKey) < 32)
    throw new InvalidOperationException("JWT için en az 32 baytlık Jwt__Key ortam değişkeni gereklidir.");
builder.Configuration["Jwt:Key"] = jwtKey;

var issuer = builder.Configuration["Jwt:Issuer"] ?? "AkilliDersSinavAPI";
var audience = builder.Configuration["Jwt:Audience"] ?? "AkilliDersSinavFrontend";
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true, ValidIssuer = issuer,
            ValidateAudience = true, ValidAudience = audience,
            ValidateLifetime = true, ClockSkew = TimeSpan.FromSeconds(30),
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey))
        };
        options.Events = new JwtBearerEvents
        {
            OnTokenValidated = async context =>
            {
                var idText = context.Principal?.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
                if (!int.TryParse(idText, out var id)) { context.Fail("Geçersiz kullanıcı."); return; }
                var db = context.HttpContext.RequestServices.GetRequiredService<AppDbContext>();
                var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, context.HttpContext.RequestAborted);
                var role = context.Principal?.FindFirst(System.Security.Claims.ClaimTypes.Role)?.Value;
                if (user is null || !user.Aktif || user.Rol != role) context.Fail("Kullanıcı etkin değil veya rolü değişti.");
            }
        };
    });
builder.Services.AddAuthorization();

var allowedOrigins = (builder.Configuration["AllowedOrigins"] ?? "http://localhost:5173,http://127.0.0.1:5173")
    .Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);
builder.Services.AddCors(options => options.AddPolicy("FrontendCors", policy =>
    policy.WithOrigins(allowedOrigins).AllowAnyHeader().AllowAnyMethod()));

var app = builder.Build();
await using (var scope = app.Services.CreateAsyncScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    await db.Database.EnsureCreatedAsync();
    if (app.Environment.IsDevelopment() && (Environment.GetEnvironmentVariable("SEED_DEMO_DATA") == "true" || builder.Configuration.GetValue<bool>("DemoSeed")))
        await AppDbContext.SeedDemoDataAsync(db);
    await BootstrapAdminIfConfiguredAsync(db, scope.ServiceProvider.GetRequiredService<PasswordHasher<User>>(), builder.Configuration);
}

if (app.Environment.IsDevelopment()) { app.UseSwagger(); app.UseSwaggerUI(); }
app.UseCors("FrontendCors");
app.UseAuthentication();
app.UseAuthorization();
app.MapHealthChecks("/health");
app.MapGet("/health/database", async (AppDbContext db, CancellationToken ct) =>
    await db.Database.CanConnectAsync(ct)
        ? Results.Ok(new { status = "ok", database = "PostgreSQL" })
        : Results.StatusCode(StatusCodes.Status503ServiceUnavailable));
app.MapControllers();
app.Run();

static string PostgresConnectionString(string value)
{
    if (value.StartsWith("Host=", StringComparison.OrdinalIgnoreCase)) return value;
    if (!Uri.TryCreate(value, UriKind.Absolute, out var uri) ||
        uri.Scheme is not ("postgres" or "postgresql"))
        throw new InvalidOperationException("DATABASE_URL geçerli bir PostgreSQL bağlantısı olmalıdır.");
    var userInfo = uri.UserInfo.Split(':', 2);
    if (userInfo.Length == 0 || string.IsNullOrWhiteSpace(userInfo[0]))
        throw new InvalidOperationException("DATABASE_URL içinde PostgreSQL kullanıcı adı eksik.");
    var builder = new NpgsqlConnectionStringBuilder
    {
        Host = uri.Host,
        Port = uri.Port > 0 ? uri.Port : 5432,
        Database = Uri.UnescapeDataString(uri.AbsolutePath.TrimStart('/')),
        Username = Uri.UnescapeDataString(userInfo[0]),
        Password = userInfo.Length > 1 ? Uri.UnescapeDataString(userInfo[1]) : "",
        SslMode = SslMode.Require,
        Timeout = 15,
        CommandTimeout = 30
    };
    return builder.ConnectionString;
}


static async Task BootstrapAdminIfConfiguredAsync(AppDbContext db, PasswordHasher<User> hasher, IConfiguration configuration)
{
    var email = configuration["BootstrapAdmin:Email"]?.Trim().ToLowerInvariant();
    var password = configuration["BootstrapAdmin:Password"];
    if (string.IsNullOrWhiteSpace(email) && string.IsNullOrWhiteSpace(password)) return;
    if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(password) ||
        !new System.ComponentModel.DataAnnotations.EmailAddressAttribute().IsValid(email) || password.Length < 16)
        throw new InvalidOperationException("İlk yönetici hesabı için geçerli BootstrapAdmin__Email ve en az 16 karakterli BootstrapAdmin__Password gereklidir.");

    var existing = await db.Users.FirstOrDefaultAsync(user => user.Email == email);
    if (existing is not null)
    {
        if (existing.Rol != "Admin") throw new InvalidOperationException("İlk yönetici e-postası zaten yönetici olmayan bir kullanıcıya ait.");
        return;
    }

    var admin = new User
    {
        AdSoyad = configuration["BootstrapAdmin:Name"]?.Trim() is { Length: > 0 } name ? name : "Proje Yöneticisi",
        Email = email,
        Rol = "Admin"
    };
    admin.PasswordHash = hasher.HashPassword(admin, password);
    db.Users.Add(admin);
    await db.SaveChangesAsync();
}
public partial class Program;
