using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using System.Globalization;
using backend.Data;
using backend.Models;
using backend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;

namespace backend.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AuthController(AppDbContext db, IConfiguration config, PasswordHasher<User> hasher) : ControllerBase
{
    public record RegisterRequest(string AdSoyad, string Email, string Password, string? OgrenciNo);
    public record LoginRequest(string Email, string Password);

    [HttpPost("register")]
    [AllowAnonymous]
    public async Task<IActionResult> Register(RegisterRequest request, CancellationToken cancellationToken)
    {
        var email = request.Email?.Trim().ToLowerInvariant() ?? "";
        var name = request.AdSoyad?.Trim() ?? "";
        var studentNo = request.OgrenciNo?.Trim();
        if (!IsValidName(name) ||
            !IsValidEmail(email) ||
            !IsValidStudentNo(studentNo) ||
            !PasswordRules.IsValid(request.Password))
            return BadRequest(new { message = "Ad soyad, geçerli e-posta ve harf-rakam içeren 8-128 karakter arası şifre girin." });

        if (await db.Users.AnyAsync(x => x.Email == email, cancellationToken))
            return Conflict(new { message = "Bu e-posta adresi zaten kayıtlı." });

        if (studentNo is { Length: > 0 } && await db.Users.AnyAsync(x => x.OgrenciNo == studentNo, cancellationToken))
            return Conflict(new { message = "Bu öğrenci numarası zaten kayıtlı." });

        var user = new User { AdSoyad = name, Email = email, Rol = "Ogrenci", OgrenciNo = studentNo };
        user.PasswordHash = hasher.HashPassword(user, request.Password);
        db.Users.Add(user);
        try { await db.SaveChangesAsync(cancellationToken); }
        catch (DbUpdateException) { return Conflict(new { message = "Bu e-posta adresi zaten kayıtlı." }); }
        return Ok(LoginResult(user));
    }

    [HttpPost("login")]
    [AllowAnonymous]
    public async Task<IActionResult> Login(LoginRequest request, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Email) || string.IsNullOrWhiteSpace(request.Password))
            return BadRequest(new { message = "E-posta ve şifre zorunludur." });

        var email = request.Email.Trim().ToLowerInvariant();
        var user = await db.Users.FirstOrDefaultAsync(x => x.Email == email, cancellationToken);
        if (user is null || hasher.VerifyHashedPassword(user, user.PasswordHash, request.Password) == PasswordVerificationResult.Failed)
            return Unauthorized(new { message = "E-posta veya şifre hatalı." });
        if (!user.Aktif)
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Bu hesap devre dışı. Erişim için sistem yöneticisine başvurun." });

        return Ok(LoginResult(user));
    }

    [HttpGet("me")]
    [Authorize]
    public async Task<IActionResult> Me(CancellationToken cancellationToken)
    {
        var id = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id && x.Aktif, cancellationToken);
        return user is null ? Unauthorized() : Ok(UserDto(user));
    }

    private object LoginResult(User user)
    {
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(config["Jwt:Key"]!));
        var token = new JwtSecurityToken(
            issuer: config["Jwt:Issuer"] ?? "AkilliDersSinavAPI",
            audience: config["Jwt:Audience"] ?? "AkilliDersSinavFrontend",
            claims: new[]
            {
                new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
                new Claim(ClaimTypes.Email, user.Email),
                new Claim(ClaimTypes.Name, user.AdSoyad),
                new Claim(ClaimTypes.Role, user.Rol)
            },
            notBefore: DateTime.UtcNow,
            expires: DateTime.UtcNow.AddHours(2),
            signingCredentials: new SigningCredentials(key, SecurityAlgorithms.HmacSha256));
        return new { token = new JwtSecurityTokenHandler().WriteToken(token), user = UserDto(user) };
    }

    private static object UserDto(User user) => new { user.Id, user.AdSoyad, user.Email, user.Rol, user.OgrenciNo };

    private static bool IsValidEmail(string email)
    {
        if (string.IsNullOrWhiteSpace(email) || email.Contains("..", StringComparison.Ordinal)) return false;
        if (!new System.ComponentModel.DataAnnotations.EmailAddressAttribute().IsValid(email)) return false;
        var at = email.LastIndexOf('@');
        var domain = at < 0 ? "" : email[(at + 1)..];
        return domain.Contains('.') && domain.Split('.').All(part => part.Length > 0);
    }

    private static bool IsValidName(string name) =>
        name.Length is >= 2 and <= 120 && name.Any(char.IsLetter) &&
        name.EnumerateRunes().All(rune => Rune.IsLetter(rune) || Rune.GetUnicodeCategory(rune) is UnicodeCategory.NonSpacingMark or UnicodeCategory.SpacingCombiningMark || rune.Value is ' ' or '-' or '\'' or '’' or '.');

    private static bool IsValidStudentNo(string? value) => string.IsNullOrWhiteSpace(value) || value.Length is >= 5 and <= 20 && value.All(char.IsDigit);
}
