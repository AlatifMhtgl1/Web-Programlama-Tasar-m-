using backend.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace backend.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();
    public DbSet<Course> Courses => Set<Course>();
    public DbSet<CourseSchedule> CourseSchedules => Set<CourseSchedule>();
    public DbSet<Enrollment> Enrollments => Set<Enrollment>();
    public DbSet<Room> Rooms => Set<Room>();
    public DbSet<ExamSession> ExamSessions => Set<ExamSession>();
    public DbSet<ExamSeat> ExamSeats => Set<ExamSeat>();
    public DbSet<TermSettings> TermSettings => Set<TermSettings>();
    public DbSet<ExamPreference> ExamPreferences => Set<ExamPreference>();
    public DbSet<ChatLog> ChatLogs => Set<ChatLog>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<User>(entity =>
        {
            entity.Property(x => x.AdSoyad).HasMaxLength(120).IsRequired();
            entity.Property(x => x.Email).HasMaxLength(180).IsRequired();
            entity.Property(x => x.PasswordHash).HasMaxLength(500).IsRequired();
            entity.Property(x => x.Rol).HasMaxLength(20).IsRequired();
            entity.HasIndex(x => x.Email).IsUnique();
        });

        modelBuilder.Entity<Course>(entity =>
        {
            entity.Property(x => x.Kod).HasMaxLength(20).IsRequired();
            entity.Property(x => x.Ad).HasMaxLength(160).IsRequired();
            entity.HasIndex(x => x.Kod).IsUnique();
            entity.HasOne(x => x.Akademisyen).WithMany().HasForeignKey(x => x.AkademisyenId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<CourseSchedule>(entity =>
        {
            entity.Property(x => x.Gun).HasMaxLength(12).IsRequired();
            entity.Property(x => x.Baslangic).HasMaxLength(5).IsRequired();
            entity.Property(x => x.Bitis).HasMaxLength(5).IsRequired();
            entity.HasOne(x => x.Course).WithMany(x => x.Saatler).HasForeignKey(x => x.CourseId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.Room).WithMany(x => x.DersProgramlari).HasForeignKey(x => x.RoomId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<Enrollment>(entity =>
        {
            entity.HasIndex(x => new { x.StudentId, x.CourseId }).IsUnique();
            entity.HasOne(x => x.Student).WithMany().HasForeignKey(x => x.StudentId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.Course).WithMany(x => x.Kayitlar).HasForeignKey(x => x.CourseId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Room>(entity =>
        {
            entity.Property(x => x.Ad).HasMaxLength(80).IsRequired();
            entity.HasIndex(x => x.Ad).IsUnique();
        });

        modelBuilder.Entity<ExamSession>(entity =>
        {
            entity.Property(x => x.Durum).HasMaxLength(20).IsRequired();
            entity.HasIndex(x => x.CourseId).IsUnique();
            entity.HasOne(x => x.Course).WithMany().HasForeignKey(x => x.CourseId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.Gozetmen).WithMany().HasForeignKey(x => x.GozetmenId)
                .OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<ExamSeat>(entity =>
        {
            entity.HasIndex(x => new { x.ExamSessionId, x.StudentId }).IsUnique();
            entity.HasIndex(x => new { x.ExamSessionId, x.RoomId, x.SiraNo }).IsUnique();
            entity.HasOne(x => x.ExamSession).WithMany(x => x.Koltuklar).HasForeignKey(x => x.ExamSessionId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.Student).WithMany().HasForeignKey(x => x.StudentId)
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(x => x.Room).WithMany(x => x.SinavKoltuklari).HasForeignKey(x => x.RoomId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<TermSettings>(entity =>
        {
            entity.Property(x => x.Ad).HasMaxLength(120).IsRequired();
            entity.Property(x => x.OturumSaatleri).HasMaxLength(300).IsRequired();
            entity.Property(x => x.SecimBaslangic).HasColumnType("timestamp without time zone");
            entity.Property(x => x.SecimBitis).HasColumnType("timestamp without time zone");
            entity.Property(x => x.SinavBaslangic).HasColumnType("timestamp without time zone");
            entity.Property(x => x.SinavBitis).HasColumnType("timestamp without time zone");
        });

        modelBuilder.Entity<ExamPreference>(entity =>
        {
            entity.Property(x => x.TercihMetni).HasMaxLength(250);
            entity.HasIndex(x => new { x.CourseId, x.LecturerId }).IsUnique();
            entity.HasOne(x => x.Course).WithMany().HasForeignKey(x => x.CourseId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.Lecturer).WithMany().HasForeignKey(x => x.LecturerId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<ChatLog>(entity =>
        {
            entity.Property(x => x.Soru).HasMaxLength(1000).IsRequired();
            entity.Property(x => x.Yanit).HasMaxLength(4000).IsRequired();
            entity.HasIndex(x => new { x.UserId, x.OlusturulmaTarihiUtc });
            entity.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });
    }

    public static async Task SeedDemoDataAsync(AppDbContext db, CancellationToken cancellationToken = default)
    {
        if (await db.Users.AnyAsync(cancellationToken)) return;

        var hasher = new PasswordHasher<User>();
        var admin = DemoUser("Sistem Yöneticisi", "admin@kampusakisi.test", "Admin");
        var lecturer = DemoUser("Dr. Fulya Akdeniz", "akademisyen@kampusakisi.test", "Akademisyen");
        var student = DemoUser("Ali Yılmaz", "ogrenci@kampusakisi.test", "Ogrenci", "240502001");

        admin.PasswordHash = hasher.HashPassword(admin, "AkisAdmin2026!Demo");
        lecturer.PasswordHash = hasher.HashPassword(lecturer, "Akademisyen2026!Demo");
        student.PasswordHash = hasher.HashPassword(student, "Ogrenci2026!Demo");

        db.Users.AddRange(admin, lecturer, student);
        db.Rooms.AddRange(
            new Room { Ad = "D-101", Kapasite = 40 },
            new Room { Ad = "D-204", Kapasite = 32 },
            new Room { Ad = "B-102", Kapasite = 48 }
        );
        db.TermSettings.Add(new TermSettings
        {
            Ad = "2026-2027 Güz Dönemi",
            SecimBaslangic = new DateTime(2026, 9, 1),
            SecimBitis = new DateTime(2026, 12, 15),
            SinavBaslangic = new DateTime(2027, 1, 10),
            SinavBitis = new DateTime(2027, 1, 22),
            OturumSaatleri = "09:00-12:00;13:00-16:00",
            SinavSuresiDakika = 90
        });
        await db.SaveChangesAsync(cancellationToken);

        var room1 = await db.Rooms.SingleAsync(x => x.Ad == "D-101", cancellationToken);
        var room2 = await db.Rooms.SingleAsync(x => x.Ad == "D-204", cancellationToken);
        var room3 = await db.Rooms.SingleAsync(x => x.Ad == "B-102", cancellationToken);

        var courses = new[]
        {
            new Course
            {
                Kod = "BLM201", Ad = "Veri Yapıları", Kontenjan = 40, AkademisyenId = lecturer.Id,
                Saatler = [new() { Gun = "Pzt", Baslangic = "09:00", Bitis = "11:00", RoomId = room1.Id }]
            },
            new Course
            {
                Kod = "YMH305", Ad = "Web Programlama", Kontenjan = 35, AkademisyenId = lecturer.Id,
                Saatler = [new() { Gun = "Sal", Baslangic = "10:00", Bitis = "12:00", RoomId = room2.Id }]
            },
            new Course
            {
                Kod = "YMH302", Ad = "Veritabanı Yönetim Sistemleri", Kontenjan = 45, AkademisyenId = lecturer.Id,
                Saatler = [new() { Gun = "Car", Baslangic = "13:00", Bitis = "15:00", RoomId = room3.Id }]
            },
            new Course
            {
                Kod = "MAT204", Ad = "Olasılık ve İstatistik", Kontenjan = 30, AkademisyenId = lecturer.Id,
                Saatler = [new() { Gun = "Cum", Baslangic = "09:00", Bitis = "11:00", RoomId = room3.Id }]
            }
        };

        db.Courses.AddRange(courses);
        await db.SaveChangesAsync(cancellationToken);
        db.Enrollments.Add(new Enrollment { StudentId = student.Id, CourseId = courses[0].Id });
        await db.SaveChangesAsync(cancellationToken);

        User DemoUser(string name, string email, string role, string? studentNo = null) => new()
        {
            AdSoyad = name,
            Email = email,
            Rol = role,
            OgrenciNo = studentNo,
            Aktif = true
        };
    }
}
