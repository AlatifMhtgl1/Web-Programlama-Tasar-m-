using System.Globalization;
using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.VisualBasic.FileIO;
using ClosedXML.Excel;
using backend.Data;
using backend.Models;
using backend.Services;

namespace backend.Controllers;

[ApiController, Route("api/[controller]"), Authorize(Roles = "Admin")]
public class AdminController(AppDbContext db, ExamPlanningService planner, EnrollmentService enrollmentService, PasswordHasher<User> hasher) : ControllerBase
{
    public record CreateCourseRequest(string Kod, string Ad, int AkademisyenId, int Kontenjan, string Gun, string Baslangic, string Bitis, string Derslik);
    public record CreateRoomRequest(string Ad, int Kapasite);
    public record CreateUserRequest(string AdSoyad, string Email, string Password, string Rol, string? OgrenciNo);
    public record TermRequest(string Ad, DateTime SecimBaslangic, DateTime SecimBitis, DateTime SinavBaslangic, DateTime SinavBitis, string Oturumlar, int SinavSuresiDakika = 90);
    public record ExamChangeRequest(DateTime Baslangic);
    public record UserUpdateRequest(string Rol, bool Aktif);
    public record ActivePasswordResetRequest(string StudentPassword, string LecturerPassword);

    [HttpGet("overview")]
    public async Task<IActionResult> Overview(CancellationToken ct) => Ok(new
    {
        courses = await db.Courses.CountAsync(ct),
        students = await db.Users.CountAsync(x => x.Rol == "Ogrenci" && x.Aktif, ct),
        lecturers = await db.Users.CountAsync(x => x.Rol == "Akademisyen" && x.Aktif, ct),
        rooms = await db.Rooms.CountAsync(ct),
        enrollments = await db.Enrollments.CountAsync(ct),
        publishedExams = await db.ExamSessions.CountAsync(x => x.Durum == "Yayında", ct)
    });

    [HttpGet("courses")]
    public async Task<IActionResult> Courses(CancellationToken ct)
    {
        var courses = await db.Courses.AsNoTracking().Include(x => x.Akademisyen).Include(x => x.Saatler).ThenInclude(x => x.Room)
            .Include(x => x.Kayitlar).ToListAsync(ct);
        return Ok(courses.Select(x => new { x.Id, x.Kod, x.Ad, x.Kontenjan, kayitliSayisi = x.Kayitlar.Count,
            akademisyenId = x.AkademisyenId, akademisyen = x.Akademisyen!.AdSoyad,
            saatler = x.Saatler.Select(s => new { Gun = ScheduleRules.NormalizeDay(s.Gun), s.Baslangic, s.Bitis, derslik = s.Room!.Ad }) }));
    }

    [HttpGet("rooms")]
    public async Task<IActionResult> Rooms(CancellationToken ct) => Ok(await db.Rooms.AsNoTracking().OrderBy(x => x.Ad).Select(x => new { x.Id, x.Ad, x.Kapasite }).ToListAsync(ct));

    [HttpGet("users")]
    public async Task<IActionResult> Users(CancellationToken ct) => Ok(await db.Users.AsNoTracking().OrderBy(x => x.AdSoyad).Select(x => new { x.Id, x.AdSoyad, x.Email, x.Rol, x.OgrenciNo, x.Aktif }).ToListAsync(ct));

    [HttpPost("users")]
    public async Task<IActionResult> CreateUser(CreateUserRequest request, CancellationToken ct)
    {
        var name = request.AdSoyad?.Trim() ?? "";
        var email = request.Email?.Trim().ToLowerInvariant() ?? "";
        var studentNo = request.OgrenciNo?.Trim();
        if (!IsValidName(name) || !IsValidEmail(email) ||
            (request.Rol == "Ogrenci" && !IsValidStudentNo(studentNo)))
            return BadRequest(new { message = "Ad soyad ve geçerli bir e-posta girin." });
        if (request.Rol is not ("Ogrenci" or "Akademisyen" or "Test"))
            return BadRequest(new { message = "Öğrenci, akademisyen veya test hesabı oluşturabilirsiniz." });
        if (!PasswordRules.IsValid(request.Password))
            return BadRequest(new { message = "Şifre harf ve rakam içeren 8-128 karakter olmalıdır." });
        if (await db.Users.AnyAsync(x => x.Email == email, ct))
            return Conflict(new { message = "Bu e-posta adresi zaten kayıtlı." });
        if (request.Rol == "Ogrenci" && studentNo is { Length: > 0 } && await db.Users.AnyAsync(x => x.OgrenciNo == studentNo, ct))
            return Conflict(new { message = "Bu öğrenci numarası zaten kayıtlı." });

        var account = new User
        {
            AdSoyad = name,
            Email = email,
            Rol = request.Rol,
            OgrenciNo = request.Rol == "Ogrenci" ? studentNo : null
        };
        account.PasswordHash = hasher.HashPassword(account, request.Password);
        db.Users.Add(account);
        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateException) { return Conflict(new { message = "Bu e-posta adresi zaten kayıtlı." }); }

        return Ok(new { account.Id, account.AdSoyad, account.Email, account.Rol, account.OgrenciNo, account.Aktif });
    }

    [HttpGet("exams")]
    public async Task<IActionResult> GetExamPlan(CancellationToken ct) =>
        Ok(await planner.GetCurrentPlanAsync(ct));

    [HttpPost("courses")]
    public async Task<IActionResult> CreateCourse(CreateCourseRequest request, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.Kod) || request.Kod.Trim().Length > 20 || string.IsNullOrWhiteSpace(request.Ad) ||
            request.Ad.Trim().Length > 160 || request.Kontenjan is < 1 or > 5000 || !ScheduleRules.TryReadTime(request.Baslangic, out var start) ||
            !ScheduleRules.TryReadTime(request.Bitis, out var end) || end - start < TimeSpan.FromMinutes(30) || end - start > TimeSpan.FromHours(8) || string.IsNullOrWhiteSpace(ScheduleRules.NormalizeDay(request.Gun)))
            return BadRequest(new { message = "Ders ve haftalık saat bilgileri geçersiz." });
        if (await db.Courses.AnyAsync(x => x.Kod.ToLower() == request.Kod.Trim().ToLower(), ct))
            return Conflict(new { message = "Bu ders kodu zaten kayıtlı." });
        if (!await db.Users.AnyAsync(x => x.Id == request.AkademisyenId && x.Rol == "Akademisyen" && x.Aktif, ct))
            return BadRequest(new { message = "Etkin akademisyen seçilmelidir." });
        var room = await db.Rooms.FirstOrDefaultAsync(x => x.Ad.ToLower() == request.Derslik.Trim().ToLower(), ct);
        if (room is null) return BadRequest(new { message = "Önce seçilen dersliği ekleyin." });
        if (room.Kapasite < request.Kontenjan)
            return BadRequest(new { message = $"Derslik kapasitesi ({room.Kapasite}) ders kontenjanından düşük olamaz." });
        var day = ScheduleRules.NormalizeDay(request.Gun);
        var startText = start.ToString("HH:mm"); var endText = end.ToString("HH:mm");
        var requestedSlot = new CourseSchedule { Gun = day, Baslangic = startText, Bitis = endText };
        var roomSchedules = await db.CourseSchedules.Where(x => x.RoomId == room.Id && x.Gun == day).ToListAsync(ct);
        if (roomSchedules.Any(existing => ScheduleRules.BlocksOverlap(requestedSlot, existing)))
            return Conflict(new { message = "Seçilen derslik bu gün ve saat aralığında başka bir derse ayrılmış." });
        var lecturerSchedules = await db.CourseSchedules.Include(x => x.Course)
            .Where(x => x.Gun == day && x.Course!.AkademisyenId == request.AkademisyenId).ToListAsync(ct);
        if (lecturerSchedules.Any(existing => ScheduleRules.BlocksOverlap(requestedSlot, existing)))
            return Conflict(new { message = "Seçilen akademisyen bu gün ve saat aralığında başka bir derse atanmış." });
        var course = new Course { Kod = request.Kod.Trim().ToUpperInvariant(), Ad = request.Ad.Trim(), Kontenjan = request.Kontenjan,
            AkademisyenId = request.AkademisyenId,
            Saatler = [new CourseSchedule { Gun = day, Baslangic = startText, Bitis = endText, RoomId = room.Id }] };
        db.Courses.Add(course);
        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateException) { return Conflict(new { message = "Bu ders kodu zaten kayıtlı." }); }
        return Ok(new { course.Id, course.Kod, course.Ad });
    }

    [HttpPut("courses/{id:int}")]
    public async Task<IActionResult> UpdateCourse(int id, CreateCourseRequest request, CancellationToken ct)
    {
        var course = await db.Courses.Include(x => x.Saatler).FirstOrDefaultAsync(x => x.Id == id, ct);
        if (course is null) return NotFound(new { message = "Ders bulunamadı." });
        if (string.IsNullOrWhiteSpace(request.Kod) || request.Kod.Trim().Length > 20 || string.IsNullOrWhiteSpace(request.Ad) ||
            request.Ad.Trim().Length > 160 || request.Kontenjan is < 1 or > 5000 ||
            !ScheduleRules.TryReadTime(request.Baslangic, out var start) || !ScheduleRules.TryReadTime(request.Bitis, out var end) || end - start < TimeSpan.FromMinutes(30) || end - start > TimeSpan.FromHours(8) ||
            string.IsNullOrWhiteSpace(ScheduleRules.NormalizeDay(request.Gun)))
            return BadRequest(new { message = "Ders ve haftalık saat bilgileri geçersiz." });
        if (await db.Courses.AnyAsync(x => x.Id != id && x.Kod.ToLower() == request.Kod.Trim().ToLower(), ct))
            return Conflict(new { message = "Bu ders kodu zaten kayıtlı." });
        var room = await db.Rooms.FirstOrDefaultAsync(x => x.Ad.ToLower() == request.Derslik.Trim().ToLower(), ct);
        if (room is null || !await db.Users.AnyAsync(x => x.Id == request.AkademisyenId && x.Rol == "Akademisyen" && x.Aktif, ct))
            return BadRequest(new { message = "Derslik veya akademisyen bulunamadı." });
        if (room.Kapasite < request.Kontenjan)
            return BadRequest(new { message = $"Derslik kapasitesi ({room.Kapasite}) ders kontenjanından düşük olamaz." });
        var day = ScheduleRules.NormalizeDay(request.Gun);
        var startText = start.ToString("HH:mm"); var endText = end.ToString("HH:mm");
        var requestedSlot = new CourseSchedule { Gun = day, Baslangic = startText, Bitis = endText };
        var roomSchedules = await db.CourseSchedules.Where(x => x.CourseId != id && x.RoomId == room.Id && x.Gun == day).ToListAsync(ct);
        if (roomSchedules.Any(existing => ScheduleRules.BlocksOverlap(requestedSlot, existing)))
            return Conflict(new { message = "Seçilen derslik bu gün ve saat aralığında başka bir derse ayrılmış." });
        var lecturerSchedules = await db.CourseSchedules.Include(x => x.Course)
            .Where(x => x.CourseId != id && x.Gun == day && x.Course!.AkademisyenId == request.AkademisyenId).ToListAsync(ct);
        if (lecturerSchedules.Any(existing => ScheduleRules.BlocksOverlap(requestedSlot, existing)))
            return Conflict(new { message = "Seçilen akademisyen bu gün ve saat aralığında başka bir derse atanmış." });

        var enrollmentCount = await db.Enrollments.CountAsync(x => x.CourseId == id, ct);
        if (request.Kontenjan < enrollmentCount)
            return Conflict(new { message = $"Bu derse {enrollmentCount} öğrenci kayıtlı; kontenjan bunun altına indirilemez." });

        var currentStudents = await db.Enrollments.Where(x => x.CourseId == id).Select(x => x.StudentId).ToListAsync(ct);
        if (currentStudents.Count > 0)
        {
            var newSlot = new CourseSchedule { Gun = day, Baslangic = startText, Bitis = endText };
            var conflictingSchedule = await db.CourseSchedules.Include(x => x.Course)
                .Where(x => x.CourseId != id && x.Gun == day && x.Course!.Kayitlar.Any(e => currentStudents.Contains(e.StudentId)))
                .ToListAsync(ct);
            var conflict = conflictingSchedule.FirstOrDefault(x => ScheduleRules.BlocksOverlap(newSlot, x));
            if (conflict is not null)
                return Conflict(new { message = $"Saat değişikliği, bu öğrencilerin kayıtlı olduğu {conflict.Course!.Kod} dersiyle çakışıyor." });
        }

        course.Kod = request.Kod.Trim().ToUpperInvariant(); course.Ad = request.Ad.Trim(); course.Kontenjan = request.Kontenjan; course.AkademisyenId = request.AkademisyenId;
        var slot = course.Saatler.FirstOrDefault();
        if (slot is null) course.Saatler.Add(new CourseSchedule { Gun = day, Baslangic = startText, Bitis = endText, RoomId = room.Id });
        else { slot.Gun = day; slot.Baslangic = startText; slot.Bitis = endText; slot.RoomId = room.Id; }
        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateException) { return Conflict(new { message = "Bu ders kodu zaten kayıtlı." }); }
        return Ok(new { message = "Ders güncellendi." });
    }

    [HttpDelete("courses/{id:int}")]
    public async Task<IActionResult> DeleteCourse(int id, [FromQuery] bool confirm = false, CancellationToken ct = default)
    {
        var course = await db.Courses.FindAsync([id], ct);
        if (course is null) return NotFound();
        var enrollmentCount = await db.Enrollments.CountAsync(x => x.CourseId == id, ct);
        if (enrollmentCount > 0 && !confirm)
            return Conflict(new { message = $"Bu derse {enrollmentCount} öğrenci kayıtlı. Silmek için arayüzdeki onayı verin." });
        db.Courses.Remove(course);
        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateException) { return Conflict(new { message = "Bu ders mevcut sınav veya kayıt verileri nedeniyle silinemedi." }); }
        return NoContent();
    }

    [HttpPost("rooms")]
    public async Task<IActionResult> CreateRoom(CreateRoomRequest request, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.Ad) || request.Ad.Trim().Length > 80 || request.Kapasite is < 1 or > 2000)
            return BadRequest(new { message = "Salon adı ve kapasitesi geçerli olmalıdır." });
        if (await db.Rooms.AnyAsync(x => x.Ad.ToLower() == request.Ad.Trim().ToLower(), ct))
            return Conflict(new { message = "Bu salon adı zaten kayıtlı." });
        var room = new Room { Ad = request.Ad.Trim(), Kapasite = request.Kapasite };
        db.Rooms.Add(room);
        try { await db.SaveChangesAsync(ct); } catch (DbUpdateException) { return Conflict(new { message = "Bu salon adı zaten kayıtlı." }); }
        return Ok(new { room.Id, room.Ad, room.Kapasite });
    }

    [HttpPut("rooms/{id:int}")]
    public async Task<IActionResult> UpdateRoom(int id, CreateRoomRequest request, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.Ad) || request.Ad.Trim().Length > 80 || request.Kapasite is < 1 or > 2000)
            return BadRequest(new { message = "Salon adı ve kapasitesi geçerli olmalıdır." });
        var room = await db.Rooms.FindAsync([id], ct);
        if (room is null) return NotFound(new { message = "Salon bulunamadı." });
        if (await db.Rooms.AnyAsync(x => x.Id != id && x.Ad.ToLower() == request.Ad.Trim().ToLower(), ct))
            return Conflict(new { message = "Bu salon adı zaten kayıtlı." });
        var largestCourse = await db.CourseSchedules.Where(x => x.RoomId == id).Select(x => (int?)x.Course!.Kontenjan).MaxAsync(ct);
        if (largestCourse > request.Kapasite)
            return Conflict(new { message = $"Bu derslikte tanımlı bir dersin kontenjanı {largestCourse}; kapasite daha düşük olamaz." });
        var largestExam = await db.ExamSeats.Where(x => x.RoomId == id).GroupBy(x => x.ExamSessionId).Select(x => (int?)x.Count()).MaxAsync(ct);
        if (largestExam > request.Kapasite)
            return Conflict(new { message = $"Bu derslikte {largestExam} kişilik yayınlanmış bir sınav planı var; kapasite daha düşük olamaz." });
        room.Ad = request.Ad.Trim(); room.Kapasite = request.Kapasite;
        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateException) { return Conflict(new { message = "Bu salon adı zaten kayıtlı." }); }
        return Ok(new { room.Id, room.Ad, room.Kapasite });
    }

    [HttpDelete("rooms/{id:int}")]
    public async Task<IActionResult> DeleteRoom(int id, CancellationToken ct)
    {
        var room = await db.Rooms.FindAsync([id], ct);
        if (room is null) return NotFound();
        db.Rooms.Remove(room);
        try { await db.SaveChangesAsync(ct); } catch (DbUpdateException) { return Conflict(new { message = "Ders veya sınavlarda kullanılan salon silinemez." }); }
        return NoContent();
    }

    [HttpPost("terms")]
    public async Task<IActionResult> SaveTerm(TermRequest request, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.Ad) || request.Ad.Trim().Length > 100 || request.SecimBaslangic.Date > request.SecimBitis.Date ||
            request.SecimBitis.Date >= request.SinavBaslangic.Date || request.SinavBaslangic.Date > request.SinavBitis.Date || request.SinavSuresiDakika is < 30 or > 480)
            return BadRequest(new { message = "Dönem tarihleri veya sınav süresi geçersiz." });
        var rawSessions = request.Oturumlar ?? "";
        var times = ParseSessions(rawSessions);
        if (times.Count == 0 || times.Count != rawSessions.Split(';', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries).Length ||
            times.Any(range => { var p = range.Split('-', 2); return !TimeOnly.TryParse(p[0], out var a) || !TimeOnly.TryParse(p[1], out var b) || b - a < TimeSpan.FromMinutes(request.SinavSuresiDakika); }) || HasOverlappingSessions(times))
            return BadRequest(new { message = "Oturumları çakışmayacak ve sınav süresini karşılayacak biçimde girin (örn. 09:00-12:00;13:00-16:00)." });
        var term = await db.TermSettings.FirstOrDefaultAsync(ct);
        if (term is null) { term = new TermSettings(); db.TermSettings.Add(term); }
        term.Ad = request.Ad.Trim(); term.SecimBaslangic = request.SecimBaslangic.Date; term.SecimBitis = request.SecimBitis.Date;
        term.SinavBaslangic = request.SinavBaslangic.Date; term.SinavBitis = request.SinavBitis.Date;
        term.OturumSaatleri = string.Join(';', times); term.SinavSuresiDakika = request.SinavSuresiDakika;
        await db.SaveChangesAsync(ct);
        return Ok(new { message = "Dönem ayarları kaydedildi." });
    }

    [HttpGet("terms")]
    public async Task<IActionResult> GetTerm(CancellationToken ct)
    {
        var term = await db.TermSettings.AsNoTracking().FirstOrDefaultAsync(ct);
        if (term is null) return NoContent();
        return Ok(new
        {
            ad = term.Ad,
            secimBaslangic = term.SecimBaslangic.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
            secimBitis = term.SecimBitis.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
            sinavBaslangic = term.SinavBaslangic.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
            sinavBitis = term.SinavBitis.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
            oturumlar = term.OturumSaatleri,
            sinavSuresiDakika = term.SinavSuresiDakika
        });
    }

    [HttpPost("imports")]
    [RequestSizeLimit(5 * 1024 * 1024)]
    public async Task<IActionResult> Import(IFormFile file, CancellationToken ct)
    {
        if (file is null || file.Length == 0 || file.Length > 5 * 1024 * 1024)
            return BadRequest(new { message = "Boş olmayan, en fazla 5 MB dosya yükleyin." });
        var extension = Path.GetExtension(file.FileName).ToLowerInvariant();
        if (extension is not (".csv" or ".xlsx")) return BadRequest(new { message = "Yalnızca CSV veya XLSX dosyası kabul edilir." });
        var rows = new List<string[]>();
        if (extension == ".xlsx")
        {
            using var stream = file.OpenReadStream();
            using var workbook = new XLWorkbook(stream);
            foreach (var row in workbook.Worksheet(1).RowsUsed()) rows.Add(row.CellsUsed().Select(c => c.GetString().Trim()).ToArray());
        }
        else
        {
            using var stream = file.OpenReadStream();
            using var reader = new StreamReader(stream, Encoding.UTF8, true);
            var content = await reader.ReadToEndAsync(ct);
            var firstLine = content.Split(new[] { "\r\n", "\n" }, StringSplitOptions.None).FirstOrDefault() ?? "";
            var delimiter = firstLine.Count(character => character == ';') > firstLine.Count(character => character == ',') ? ";" : ",";
            using var parser = new TextFieldParser(new StringReader(content)) { TextFieldType = FieldType.Delimited, HasFieldsEnclosedInQuotes = true };
            parser.SetDelimiters(delimiter);
            while (!parser.EndOfData) rows.Add(parser.ReadFields()?.Select(x => x.Trim()).ToArray() ?? []);
        }
        if (rows.Count < 2) return BadRequest(new { message = "Başlık satırı ve en az bir veri satırı gerekli." });
        var headers = rows[0].Select(NormalizeHeader).ToArray();
        var errors = new List<string>(); var inserted = 0; var updated = 0; var skipped = 0;
        var seenEmails = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var seenStudentNumbers = new HashSet<string>(StringComparer.Ordinal);
        for (var i = 1; i < rows.Count; i++)
        {
            var cells = rows[i];
            string Value(string key) { var index = Array.IndexOf(headers, key); return index >= 0 && index < cells.Length ? cells[index].Trim() : ""; }
            try
            {
                var email = Value("email").ToLowerInvariant();
                if (headers.Contains("adsoyad") && headers.Contains("email"))
                {
                    var name = Value("adsoyad");
                    var studentNo = Value("ogrencino");
                    if (!IsValidEmail(email) || !IsValidName(name)) throw new FormatException("Email ve AdSoyad geçerli olmalıdır.");
                    if (!seenEmails.Add(email)) throw new FormatException("Aynı e-posta dosyada birden fazla satırda kullanılmış.");
                    if (studentNo.Length > 0 && (!IsValidStudentNo(studentNo) || !seenStudentNumbers.Add(studentNo))) throw new FormatException("Öğrenci numarası geçersiz veya dosyada tekrar ediyor.");
                    var user = await db.Users.FirstOrDefaultAsync(x => x.Email == email, ct);
                    var isNewUser = user is null;
                    if (user is null) {
                        if (studentNo.Length > 0 && await db.Users.AnyAsync(x => x.OgrenciNo == studentNo, ct)) throw new FormatException("Öğrenci numarası başka bir hesapta kayıtlı.");
                        var password = Value("sifre");
                        if (!PasswordRules.IsValid(password)) throw new FormatException("Yeni öğrenci için Sifre sütununda harf ve rakam içeren 8-128 karakterli geçici şifre girin.");
                        user = new User { Email = email, AdSoyad = name, Rol = "Ogrenci", Aktif = true, OgrenciNo = studentNo };
                        user.PasswordHash = new Microsoft.AspNetCore.Identity.PasswordHasher<User>().HashPassword(user, password);
                        db.Users.Add(user);
                    }
                    else {
                        if (user.Rol != "Ogrenci") throw new FormatException("Bu e-posta başka roldeki hesaba ait; mevcut hesap değiştirilemedi.");
                        if (studentNo.Length > 0 && await db.Users.AnyAsync(x => x.Id != user.Id && x.OgrenciNo == studentNo, ct)) throw new FormatException("Öğrenci numarası başka bir hesapta kayıtlı.");
                        user.AdSoyad = name; user.OgrenciNo = studentNo.Length == 0 ? null : studentNo;
                    }
                    await db.SaveChangesAsync(ct);
                    if (isNewUser) inserted++; else updated++;
                }
                else if (headers.Contains("derskodu") && headers.Contains("email"))
                {
                    var user = await db.Users.FirstOrDefaultAsync(x => x.Email == email && x.Rol == "Ogrenci", ct);
                    var courseCode = Value("derskodu").ToUpperInvariant();
                    var course = await db.Courses.FirstOrDefaultAsync(x => x.Kod == courseCode, ct);
                    if (user is null || course is null) throw new FormatException("Öğrenci e-postası veya ders kodu bulunamadı.");
                    if (!user.Aktif) throw new FormatException("Devre dışı öğrenci derse kaydedilemez.");
                    if (!await db.Enrollments.AnyAsync(x => x.StudentId == user.Id && x.CourseId == course.Id, ct))
                    {
                        var result = await enrollmentService.EnrollAsync(user.Id, course.Id, ct);
                        if (!result.Success) throw new FormatException(result.Message);
                        inserted++;
                    }
                    else skipped++;
                }
                else if (headers.Contains("kod") && headers.Contains("ad") && headers.Contains("kontenjan") &&
                         headers.Contains("akademisyeneemail") && headers.Contains("gun") && headers.Contains("baslangic") &&
                         headers.Contains("bitis") && headers.Contains("derslik"))
                {
                    if (!int.TryParse(Value("kontenjan"), out var capacity) || capacity < 1) throw new FormatException("Kontenjan 1 veya daha büyük sayı olmalıdır.");
                    var importedCode = Value("kod").Trim().ToUpperInvariant();
                    var lecturerEmail = Value("akademisyeneemail").Trim().ToLowerInvariant();
                    var roomName = Value("derslik").Trim();
                    var lecturer = await db.Users.FirstOrDefaultAsync(x => x.Email == lecturerEmail && x.Rol == "Akademisyen" && x.Aktif, ct);
                    var room = await db.Rooms.FirstOrDefaultAsync(x => x.Ad.ToLower() == roomName.Trim().ToLower(), ct);
                    if (lecturer is null || room is null || !ScheduleRules.TryReadTime(Value("baslangic"), out var start) ||
                        !ScheduleRules.TryReadTime(Value("bitis"), out var end) || end - start < TimeSpan.FromMinutes(30) || end - start > TimeSpan.FromHours(8) || string.IsNullOrWhiteSpace(ScheduleRules.NormalizeDay(Value("gun"))))
                        throw new FormatException("Akademisyen, salon veya haftalık saat bilgisi geçersiz.");
                    if (importedCode.Length is < 1 or > 20 || Value("ad").Length is < 1 or > 160 || capacity > room.Kapasite)
                        throw new FormatException("Ders kodu, adı veya derslik kapasitesi geçersiz.");
                    var course = await db.Courses.Include(x => x.Saatler).FirstOrDefaultAsync(x => x.Kod.ToLower() == importedCode.ToLower(), ct);
                    var existingCourseId = course?.Id ?? 0;
                    var normalizedDay = ScheduleRules.NormalizeDay(Value("gun"));
                    var requestedSlot = new CourseSchedule { Gun = normalizedDay, Baslangic = start.ToString("HH:mm"), Bitis = end.ToString("HH:mm") };
                    var roomConflict = await db.CourseSchedules.Include(x => x.Course).Where(x => x.RoomId == room.Id && x.CourseId != existingCourseId).ToListAsync(ct);
                    if (roomConflict.Any(existing => ScheduleRules.BlocksOverlap(requestedSlot, existing))) throw new FormatException("Derslik bu saatte başka derse atanmış.");
                    var lecturerConflict = await db.CourseSchedules.Include(x => x.Course).Where(x => x.Course!.AkademisyenId == lecturer.Id && x.CourseId != existingCourseId).ToListAsync(ct);
                    if (lecturerConflict.Any(existing => ScheduleRules.BlocksOverlap(requestedSlot, existing))) throw new FormatException("Akademisyen bu saatte başka derse atanmış.");
                    if (course is not null && await db.Enrollments.CountAsync(x => x.CourseId == course.Id, ct) > capacity)
                        throw new FormatException("Yeni kontenjan mevcut öğrenci sayısının altında olamaz.");
                    var isNewCourse = course is null;
                    if (course is null) { course = new Course { Kod = importedCode, Ad = Value("ad"), Kontenjan = capacity, AkademisyenId = lecturer.Id }; db.Courses.Add(course); }
                    else { course.Ad = Value("ad"); course.Kontenjan = capacity; course.AkademisyenId = lecturer.Id; }
                    var slot = course.Saatler.FirstOrDefault();
                    if (slot is null) course.Saatler.Add(new CourseSchedule { Gun = ScheduleRules.NormalizeDay(Value("gun")), Baslangic = start.ToString("HH:mm"), Bitis = end.ToString("HH:mm"), RoomId = room.Id });
                    else { slot.Gun = ScheduleRules.NormalizeDay(Value("gun")); slot.Baslangic = start.ToString("HH:mm"); slot.Bitis = end.ToString("HH:mm"); slot.RoomId = room.Id; }
                    await db.SaveChangesAsync(ct);
                    if (isNewCourse) inserted++; else updated++;
                }
                else throw new FormatException("Başlıklar: Email,AdSoyad,OgrenciNo veya Email,DersKodu olmalıdır.");
            }
            catch (Exception ex) when (ex is FormatException or DbUpdateException)
            {
                foreach (var entry in db.ChangeTracker.Entries().Where(entry => entry.State is EntityState.Added or EntityState.Modified or EntityState.Deleted).ToList()) entry.State = EntityState.Detached;
                skipped++; errors.Add($"Satır {i + 1}: {ex.Message}");
            }
        }
        return Ok(new { summary = new { toplam = rows.Count - 1, eklenen = inserted, guncellenen = updated, atlanan = skipped, hatalar = errors } });
    }

    [HttpPost("exams/generate")]
    public async Task<IActionResult> GenerateExams(CancellationToken ct)
    {
        try { return Ok(await planner.GenerateAsync(ct)); }
        catch (InvalidOperationException ex) { return BadRequest(new { message = ex.Message }); }
    }

    [HttpPost("exams/publish")]
    public async Task<IActionResult> PublishExams(CancellationToken ct)
    {
        var result = await planner.PublishAsync(ct);
        return result.Success ? Ok(new { message = result.Message }) : Conflict(new { message = result.Message });
    }

    [HttpPut("exams/{id:int}")]
    public async Task<IActionResult> ChangeExam(int id, ExamChangeRequest request, CancellationToken ct)
    {
        var exam = await db.ExamSessions.Include(x => x.Koltuklar).FirstOrDefaultAsync(x => x.Id == id && x.Durum == "Taslak", ct);
        if (exam is null) return NotFound(new { message = "Düzenlenebilir taslak sınav bulunamadı." });
        if (request.Baslangic.Kind == DateTimeKind.Unspecified) request = request with { Baslangic = DateTime.SpecifyKind(request.Baslangic, DateTimeKind.Utc) };
        var term = await db.TermSettings.FirstAsync(ct);
        if (!planner.IsAllowedStart(term, request.Baslangic))
            return BadRequest(new { message = "Sınav başlangıcı tanımlı tarih aralığındaki oturumlardan biri olmalıdır." });
        var end = request.Baslangic.AddMinutes(term.SinavSuresiDakika);
        var lecturerId = await db.Courses.Where(x => x.Id == exam.CourseId).Select(x => x.AkademisyenId).FirstAsync(ct);
        var lecturerExams = await db.ExamSessions.Include(x => x.Course).Where(x => x.Id != id && x.Course!.AkademisyenId == lecturerId)
            .Select(x => new { x.Baslangic, x.Bitis }).ToListAsync(ct);
        if (lecturerExams.Any(x => ScheduleRules.DateTimesOverlap(request.Baslangic, end, x.Baslangic, x.Bitis)))
            return Conflict(new { message = "Bu saat ders sorumlusu akademisyenin başka sınavıyla çakışıyor." });
        var ids = exam.Koltuklar.Select(x => x.StudentId).ToArray();
        var other = await db.ExamSeats.Include(x => x.ExamSession).Where(x => x.ExamSessionId != id && x.ExamSession!.Durum != "Taslak")
            .Select(x => new { x.StudentId, x.RoomId, x.ExamSession!.Baslangic, x.ExamSession.Bitis }).ToListAsync(ct);
        var collision = await db.ExamSeats.Include(x => x.ExamSession).Where(x => x.ExamSessionId != id && x.ExamSession!.Durum == "Taslak")
            .Select(x => new { x.StudentId, x.RoomId, x.ExamSession!.Baslangic, x.ExamSession.Bitis }).ToListAsync(ct);
        if (ids.Any(student => other.Concat(collision).Any(x => x.StudentId == student && ScheduleRules.DateTimesOverlap(request.Baslangic, end, x.Baslangic, x.Bitis))))
            return Conflict(new { message = "Bu saat en az bir öğrenci için başka sınavla çakışıyor." });
        if (exam.Koltuklar.Any(seat => other.Concat(collision).Any(x => x.RoomId == seat.RoomId && ScheduleRules.DateTimesOverlap(request.Baslangic, end, x.Baslangic, x.Bitis))))
            return Conflict(new { message = "Bu saatte sınav salonlarından biri başka sınavda kullanılıyor." });
        exam.Baslangic = request.Baslangic; exam.Bitis = end;
        await db.SaveChangesAsync(ct);
        return Ok(new { message = "Sınav saati kurallara uygun olarak güncellendi." });
    }

    [HttpPut("users/{id:int}")]
    public async Task<IActionResult> UpdateUser(int id, UserUpdateRequest request, CancellationToken ct)
    {
        if (request.Rol is not ("Admin" or "Akademisyen" or "Ogrenci" or "Test")) return BadRequest(new { message = "Rol geçersiz." });
        if (id == int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!) && (!request.Aktif || request.Rol != "Admin"))
            return BadRequest(new { message = "Kendi etkin yönetici hesabınızı devre dışı bırakamaz veya rolünü değiştiremezsiniz." });
        var user = await db.Users.FindAsync([id], ct);
        if (user is null) return NotFound();
        if (user.Rol == "Akademisyen" && (request.Rol != "Akademisyen" || !request.Aktif) && await db.Courses.AnyAsync(x => x.AkademisyenId == id, ct))
            return Conflict(new { message = "Ders sorumluluğu bulunan akademisyen başka role geçirilemez veya devre dışı bırakılamaz. Önce dersleri yeniden atayın." });
        if (user.Rol == "Admin" && user.Aktif && (request.Rol != "Admin" || !request.Aktif) &&
            await db.Users.CountAsync(x => x.Rol == "Admin" && x.Aktif, ct) <= 1)
            return BadRequest(new { message = "Sistemde en az bir etkin yönetici hesabı kalmalıdır." });
        user.Rol = request.Rol; user.Aktif = request.Aktif;
        await db.SaveChangesAsync(ct);
        return Ok(new { message = "Kullanıcı güncellendi." });
    }

    [HttpPost("users/reset-active-passwords")]
    public async Task<IActionResult> ResetActivePasswords(ActivePasswordResetRequest request, CancellationToken ct)
    {
        if (!PasswordRules.IsValid(request.StudentPassword) || !PasswordRules.IsValid(request.LecturerPassword))
            return BadRequest(new { message = "Şifreler harf ve rakam içeren 8-128 karakter olmalıdır." });

        var accounts = await db.Users
            .Where(x => x.Aktif && (x.Rol == "Ogrenci" || x.Rol == "Akademisyen"))
            .ToListAsync(ct);
        var students = 0;
        var lecturers = 0;
        foreach (var account in accounts)
        {
            var password = account.Rol == "Ogrenci" ? request.StudentPassword : request.LecturerPassword;
            account.PasswordHash = hasher.HashPassword(account, password);
            if (account.Rol == "Ogrenci") students++;
            else lecturers++;
        }

        await db.SaveChangesAsync(ct);
        return Ok(new { students, lecturers });
    }

    [HttpDelete("users/{id:int}")]
    public async Task<IActionResult> DeleteUser(int id, CancellationToken ct)
    {
        var currentUserId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        if (id == currentUserId)
            return BadRequest(new { message = "Kendi hesabınızı silemezsiniz." });

        var account = await db.Users.FindAsync([id], ct);
        if (account is null) return NotFound(new { message = "Kullanıcı bulunamadı." });
        if (account.Rol == "Admin" && account.Aktif &&
            await db.Users.CountAsync(x => x.Rol == "Admin" && x.Aktif, ct) <= 1)
            return BadRequest(new { message = "Sistemde en az bir etkin yönetici hesabı kalmalıdır." });

        var hasRelatedRecords =
            await db.Courses.AnyAsync(x => x.AkademisyenId == id, ct) ||
            await db.Enrollments.AnyAsync(x => x.StudentId == id, ct) ||
            await db.ExamSeats.AnyAsync(x => x.StudentId == id, ct) ||
            await db.ExamSessions.AnyAsync(x => x.GozetmenId == id, ct) ||
            await db.ExamPreferences.AnyAsync(x => x.LecturerId == id, ct);
        if (hasRelatedRecords)
            return Conflict(new { message = "Bu hesabın ders, kayıt veya sınav ilişkileri var. Önce bu ilişkileri yönetin ya da hesabı devre dışı bırakın." });

        db.Users.Remove(account);
        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateException)
        {
            return Conflict(new { message = "Kullanıcı mevcut kayıtları nedeniyle silinemedi. Hesabı devre dışı bırakabilirsiniz." });
        }

        return NoContent();
    }

    [HttpGet("reports")]
    public async Task<IActionResult> Reports(CancellationToken ct)
    {
        var seats = await db.ExamSeats.AsNoTracking().Include(x => x.Room).Include(x => x.ExamSession)
            .Where(x => x.ExamSession!.Durum == "Yayında").ToListAsync(ct);
        var rooms = await db.Rooms.AsNoTracking().ToListAsync(ct);
        return Ok(rooms.Select(room => {
            var roomSessions = seats.Where(x => x.RoomId == room.Id).GroupBy(x => x.ExamSessionId)
                .Select(group => new { Start = group.First().ExamSession!.Baslangic, End = group.First().ExamSession!.Bitis, Count = group.Select(x => x.StudentId).Distinct().Count() }).ToList();
            var peak = roomSessions.Count == 0 ? 0 : roomSessions.Max(x => x.Count);
            var conflicts = 0;
            for (var i = 0; i < roomSessions.Count; i++)
            for (var j = i + 1; j < roomSessions.Count; j++)
                if (ScheduleRules.DateTimesOverlap(roomSessions[i].Start, roomSessions[i].End, roomSessions[j].Start, roomSessions[j].End)) conflicts++;
            var possiblePairs = roomSessions.Count * (roomSessions.Count - 1) / 2;
            var conflictRate = possiblePairs == 0 ? 0 : (int)Math.Round((double)conflicts / possiblePairs * 100, MidpointRounding.AwayFromZero);
            return new { salon = room.Ad, kapasite = room.Kapasite, kullanilan = peak,
                dolulukYuzde = room.Kapasite == 0 ? 0 : (int)Math.Round((double)peak / room.Kapasite * 100, MidpointRounding.AwayFromZero),
                cakismaSayisi = conflicts, cakismaYuzde = conflictRate };
        }));
    }

    [HttpGet("reports/export")]
    public async Task<IActionResult> ExportReports(CancellationToken ct)
    {
        var reports = await Reports(ct) as OkObjectResult;
        var rows = (IEnumerable<dynamic>)reports!.Value!;
        var text = new StringBuilder("Salon,Kapasite,Kullanilan,Doluluk Yuzdesi,Cakisma Sayisi\r\n");
        foreach (var row in rows) text.AppendLine($"{row.salon},{row.kapasite},{row.kullanilan},{row.dolulukYuzde},{row.cakismaSayisi}");
        return File(Encoding.UTF8.GetPreamble().Concat(Encoding.UTF8.GetBytes(text.ToString())).ToArray(), "text/csv", "salon-raporu.csv");
    }

    private static List<string> ParseSessions(string text) => text.Split(';', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries)
        .Select(value => value.Contains(' ') ? value[(value.IndexOf(' ') + 1)..] : value)
        .Where(value => { var p = value.Split('-', 2, StringSplitOptions.TrimEntries); return p.Length == 2 && TimeOnly.TryParse(p[0], out var a) && TimeOnly.TryParse(p[1], out var b) && a < b; }).ToList();

    private static bool HasOverlappingSessions(IReadOnlyList<string> sessions)
    {
        var ranges = sessions.Select(value => value.Split('-', 2, StringSplitOptions.TrimEntries))
            .Select(parts => (Start: TimeOnly.Parse(parts[0], CultureInfo.InvariantCulture), End: TimeOnly.Parse(parts[1], CultureInfo.InvariantCulture))).ToArray();
        for (var first = 0; first < ranges.Length; first++)
        for (var second = first + 1; second < ranges.Length; second++)
            if (ranges[first].Start < ranges[second].End && ranges[second].Start < ranges[first].End) return true;
        return false;
    }

    private static bool IsValidEmail(string? email)
    {
        if (string.IsNullOrWhiteSpace(email) || email.Contains("..", StringComparison.Ordinal)) return false;
        if (!new System.ComponentModel.DataAnnotations.EmailAddressAttribute().IsValid(email)) return false;
        var at = email.LastIndexOf('@');
        var domain = at < 0 ? "" : email[(at + 1)..];
        return domain.Contains('.') && domain.Split('.').All(part => part.Length > 0);
    }

    private static bool IsValidName(string? name) =>
        !string.IsNullOrWhiteSpace(name) && name.Trim().Length is >= 2 and <= 120 && name.Any(char.IsLetter) &&
        name.EnumerateRunes().All(rune => Rune.IsLetter(rune) || Rune.GetUnicodeCategory(rune) is System.Globalization.UnicodeCategory.NonSpacingMark or System.Globalization.UnicodeCategory.SpacingCombiningMark || rune.Value is ' ' or '-' or '\'' or '’' or '.');

    private static bool IsValidStudentNo(string? value) => string.IsNullOrWhiteSpace(value) || value.Length is >= 5 and <= 20 && value.All(char.IsDigit);

    private static string NormalizeHeader(string value) => new(value.Where(char.IsLetterOrDigit).Select(char.ToLowerInvariant).ToArray());
}

