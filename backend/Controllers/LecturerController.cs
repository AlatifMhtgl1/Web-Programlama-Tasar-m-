using System.Globalization;
using System.Security.Claims;
using backend.Data;
using backend.Models;
using backend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace backend.Controllers;

[ApiController, Route("api/[controller]"), Authorize(Roles = "Akademisyen")]
public class LecturerController(AppDbContext db) : ControllerBase
{
    public record PreferenceRequest(int CourseId, string? Preference, string[]? PreferredDays, string[]? PreferredSessions);
    private sealed record PreferenceSessionOption(string Start, string Label);

    private static readonly (string Code, string Label)[] PreferenceDays =
    [
        ("Pzt", "Pazartesi"),
        ("Sal", "Salı"),
        ("Çar", "Çarşamba"),
        ("Per", "Perşembe"),
        ("Cum", "Cuma"),
        ("Cts", "Cumartesi"),
        ("Paz", "Pazar")
    ];

    [HttpGet("courses")]
    public async Task<IActionResult> GetCourses(CancellationToken cancellationToken)
    {
        var id = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var courses = await db.Courses.AsNoTracking().Where(x => x.AkademisyenId == id)
            .Include(x => x.Kayitlar).ThenInclude(x => x.Student).OrderBy(x => x.Kod).ToListAsync(cancellationToken);
        return Ok(courses.Select(x => new
        {
            x.Id, x.Kod, x.Ad, x.Kontenjan,
            ogrenciler = x.Kayitlar.Where(e => e.Student != null).Select(e => new { e.Student!.Id, e.Student.AdSoyad, e.Student.OgrenciNo })
        }));
    }

    [HttpGet("exams")]
    public async Task<IActionResult> GetExams(CancellationToken cancellationToken)
    {
        var id = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var exams = await db.ExamSessions.AsNoTracking().Where(x => x.Durum == "Yayında" &&
                (x.Course!.AkademisyenId == id || x.GozetmenId == id))
            .Include(x => x.Course).Include(x => x.Gozetmen).Include(x => x.Koltuklar).ThenInclude(x => x.Room)
            .OrderBy(x => x.Baslangic).ToListAsync(cancellationToken);
        return Ok(exams.Select(x => new
        {
            x.Id, dersKod = x.Course!.Kod, dersAd = x.Course.Ad,
            tarih = backend.Services.CampusClock.FromUtc(x.Baslangic).ToString("dd.MM.yyyy"),
            saat = $"{backend.Services.CampusClock.FromUtc(x.Baslangic):HH:mm} - {backend.Services.CampusClock.FromUtc(x.Bitis):HH:mm}",
            salonlar = string.Join(", ", x.Koltuklar.Select(s => s.Room!.Ad).Distinct()), gozetmenMi = x.GozetmenId == id
        }));
    }

    [HttpGet("exam-preferences")]
    public async Task<IActionResult> GetExamPreferences(CancellationToken cancellationToken)
    {
        var id = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var preferences = await db.ExamPreferences.AsNoTracking()
            .Where(x => x.LecturerId == id)
            .OrderByDescending(x => x.GuncellenmeTarihiUtc)
            .Select(x => new
            {
                courseId = x.CourseId,
                preference = x.TercihMetni,
                preferredDaysText = x.TercihEdilenGun,
                preferredSessionsText = x.TercihEdilenSaat,
                updatedAt = x.GuncellenmeTarihiUtc
            })
            .ToListAsync(cancellationToken);
        return Ok(preferences.Select(x => new
        {
            x.courseId,
            x.preference,
            preferredDays = SplitPreferenceValues(x.preferredDaysText, ','),
            preferredSessions = SplitPreferenceValues(x.preferredSessionsText, ';'),
            x.updatedAt
        }));
    }

    [HttpGet("exam-preference-options")]
    public async Task<IActionResult> GetExamPreferenceOptions(CancellationToken cancellationToken)
    {
        var term = await db.TermSettings.AsNoTracking().FirstOrDefaultAsync(cancellationToken);
        return Ok(new
        {
            days = PreferenceDays.Select(x => new { code = x.Code, label = x.Label }),
            sessions = ParsePreferenceSessions(term?.OturumSaatleri)
        });
    }

    [HttpPost("exam-preference")]
    public async Task<IActionResult> SavePreference(PreferenceRequest request, CancellationToken cancellationToken)
    {
        var note = request.Preference?.Trim() ?? "";
        if (note.Length > 250)
            return BadRequest(new { message = "Ek not en fazla 250 karakter olabilir." });

        var days = new List<string>();
        foreach (var requestedDay in request.PreferredDays ?? [])
        {
            var day = string.IsNullOrWhiteSpace(requestedDay) ? "" : ScheduleRules.NormalizeDay(requestedDay);
            if (day.Length == 0)
                return BadRequest(new { message = "Tercih edilen günlerden biri geçersiz." });
            if (!days.Contains(day, StringComparer.Ordinal)) days.Add(day);
        }

        var term = await db.TermSettings.AsNoTracking().FirstOrDefaultAsync(cancellationToken);
        var availableSessions = ParsePreferenceSessions(term?.OturumSaatleri)
            .Select(x => x.Start)
            .ToHashSet(StringComparer.Ordinal);
        var sessions = new List<string>();
        foreach (var requestedSession in request.PreferredSessions ?? [])
        {
            var session = requestedSession?.Trim() ?? "";
            if (!availableSessions.Contains(session))
                return BadRequest(new { message = "Tercih edilen oturumlardan biri geçerli dönem oturumlarında bulunmuyor." });
            if (!sessions.Contains(session, StringComparer.Ordinal)) sessions.Add(session);
        }

        if (note.Length == 0 && days.Count == 0 && sessions.Count == 0)
            return BadRequest(new { message = "En az bir tercih edilen gün, oturum veya ek not girin." });

        var id = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var course = await db.Courses.FirstOrDefaultAsync(x => x.Id == request.CourseId && x.AkademisyenId == id, cancellationToken);
        if (course is null) return NotFound(new { message = "Bu ders size ait değil veya bulunamadı." });
        if (await db.ExamSessions.AnyAsync(x => x.CourseId == course.Id && x.Durum == "Yayında", cancellationToken))
            return Conflict(new { message = "Sınav programı yayımlandı; bu dersin sınav tercihi artık değiştirilemez." });
        var preference = await db.ExamPreferences.FirstOrDefaultAsync(x => x.CourseId == course.Id && x.LecturerId == id, cancellationToken);
        if (note.Length == 0 && days.Count == 0 && sessions.Count == 0)
        {
            if (preference is not null)
            {
                db.ExamPreferences.Remove(preference);
                await db.SaveChangesAsync(cancellationToken);
            }
            return Ok(new { message = "Sınav tercihi temizlendi." });
        }
        if (preference is null)
        {
            db.ExamPreferences.Add(new ExamPreference
            {
                CourseId = course.Id,
                LecturerId = id,
                TercihMetni = note,
                TercihEdilenGun = days.Count == 0 ? null : string.Join(",", days),
                TercihEdilenSaat = sessions.Count == 0 ? null : string.Join(";", sessions)
            });
        }
        else
        {
            preference.TercihMetni = note;
            preference.TercihEdilenGun = days.Count == 0 ? null : string.Join(",", days);
            preference.TercihEdilenSaat = sessions.Count == 0 ? null : string.Join(";", sessions);
            preference.GuncellenmeTarihiUtc = DateTime.UtcNow;
        }
        await db.SaveChangesAsync(cancellationToken);
        return Ok(new { message = "Sınav tercihiniz kaydedildi." });
    }

    private static string[] SplitPreferenceValues(string? value, char separator) =>
        string.IsNullOrWhiteSpace(value)
            ? []
            : value.Split(separator, StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);

    private static List<PreferenceSessionOption> ParsePreferenceSessions(string? sessionText)
    {
        var sessions = new List<PreferenceSessionOption>();
        if (string.IsNullOrWhiteSpace(sessionText)) return sessions;

        foreach (var session in sessionText.Split(';', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries))
        {
            var range = session.Split('-', 2, StringSplitOptions.TrimEntries);
            if (range.Length != 2 ||
                !TimeOnly.TryParse(range[0], CultureInfo.InvariantCulture, DateTimeStyles.None, out var start) ||
                !TimeOnly.TryParse(range[1], CultureInfo.InvariantCulture, DateTimeStyles.None, out var end) ||
                start >= end)
                continue;

            var startText = start.ToString("HH:mm", CultureInfo.InvariantCulture);
            sessions.Add(new PreferenceSessionOption(startText, $"{startText}–{end.ToString("HH:mm", CultureInfo.InvariantCulture)}"));
        }

        return sessions
            .DistinctBy(x => x.Start, StringComparer.Ordinal)
            .ToList();
    }
}
