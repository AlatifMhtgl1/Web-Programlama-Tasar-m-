using System.Globalization;
using backend.Data;
using backend.Models;
using Microsoft.EntityFrameworkCore;

namespace backend.Services;

public class ExamPlanningService(AppDbContext db)
{
    public async Task<object> GenerateAsync(CancellationToken ct)
    {
        var term = await db.TermSettings.FirstOrDefaultAsync(ct);
        if (term is null) throw new InvalidOperationException("Önce dönem tarihlerini tanımlayın.");
        var rooms = await db.Rooms.OrderByDescending(x => x.Kapasite).ToListAsync(ct);
        if (rooms.Count == 0) throw new InvalidOperationException("Önce sınav salonu ekleyin.");
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        db.ExamSessions.RemoveRange(await db.ExamSessions.Where(x => x.Durum == "Taslak").ToListAsync(ct));
        await db.SaveChangesAsync(ct);
        var publishedCourseIds = await db.ExamSessions.Where(x => x.Durum == "Yayında").Select(x => x.CourseId).ToListAsync(ct);
        var courses = await db.Courses.Include(x => x.Kayitlar)
            .Where(x => !publishedCourseIds.Contains(x.Id) && x.Kayitlar.Any())
            .OrderByDescending(x => x.Kayitlar.Count).ToListAsync(ct);
        var courseIds = courses.Select(x => x.Id).ToArray();
        var preferences = await db.ExamPreferences.AsNoTracking()
            .Where(x => courseIds.Contains(x.CourseId))
            .ToDictionaryAsync(x => x.CourseId, ct);
        var published = await db.ExamSeats.Include(x => x.ExamSession).Where(x => x.ExamSession!.Durum == "Yayında")
            .Select(x => new { x.StudentId, x.RoomId, x.ExamSession!.Baslangic, x.ExamSession.Bitis }).ToListAsync(ct);
        var publishedLecturerExams = await db.ExamSessions.AsNoTracking().Include(x => x.Course)
            .Where(x => x.Durum == "Yayında")
            .Select(x => new { lecturerId = x.Course!.AkademisyenId, x.Baslangic, x.Bitis }).ToListAsync(ct);
        var slots = MakeSlots(term).ToList();
        var busyStudents = new List<(int Id, DateTime Start, DateTime End)>();
        var busyRooms = new List<(int Id, DateTime Start, DateTime End)>();
        var busyLecturers = new List<(int Id, DateTime Start, DateTime End)>();
        var unplaced = new List<string>();
        foreach (var course in courses)
        {
            var ids = course.Kayitlar.Select(x => x.StudentId).Distinct().ToArray();
            preferences.TryGetValue(course.Id, out var preference);
            var placed = false;
            var candidateSlots = slots
                .OrderByDescending(localStart => MatchesPreference(preference, localStart))
                .ThenBy(localStart => localStart);
            foreach (var localStart in candidateSlots)
            {
                var start = CampusClock.ToUtc(localStart);
                var end = start.AddMinutes(term.SinavSuresiDakika);
                if (busyLecturers.Any(x => x.Id == course.AkademisyenId && ScheduleRules.DateTimesOverlap(start, end, x.Start, x.End)) ||
                    publishedLecturerExams.Any(x => x.lecturerId == course.AkademisyenId && ScheduleRules.DateTimesOverlap(start, end, x.Baslangic, x.Bitis))) continue;
                if (ids.Any(id => busyStudents.Any(x => x.Id == id && ScheduleRules.DateTimesOverlap(start, end, x.Start, x.End)) ||
                                  published.Any(x => x.StudentId == id && ScheduleRules.DateTimesOverlap(start, end, x.Baslangic, x.Bitis)))) continue;
                var freeRooms = rooms.Where(r => !busyRooms.Any(x => x.Id == r.Id && ScheduleRules.DateTimesOverlap(start, end, x.Start, x.End)) &&
                    !published.Any(x => x.RoomId == r.Id && ScheduleRules.DateTimesOverlap(start, end, x.Baslangic, x.Bitis))).ToList();
                if (freeRooms.Sum(x => x.Kapasite) < ids.Length) continue;
                var exam = new ExamSession { CourseId = course.Id, Baslangic = start, Bitis = end, Durum = "Taslak" };
                db.ExamSessions.Add(exam);
                var offset = 0;
                foreach (var room in freeRooms)
                {
                    var count = Math.Min(room.Kapasite, ids.Length - offset);
                    for (var i = 0; i < count; i++)
                        db.ExamSeats.Add(new ExamSeat { ExamSession = exam, StudentId = ids[offset + i], RoomId = room.Id, SiraNo = i + 1 });
                    if (count > 0) busyRooms.Add((room.Id, start, end));
                    offset += count;
                    if (offset == ids.Length) break;
                }
                busyStudents.AddRange(ids.Select(id => (id, start, end)));
                busyLecturers.Add((course.AkademisyenId, start, end));
                placed = true;
                break;
            }
            if (!placed) unplaced.Add($"{course.Kod} ({ids.Length} öğrenci): Uygun saat veya salon kapasitesi bulunamadı.");
        }
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        var exams = await db.ExamSessions.AsNoTracking().Include(x => x.Course).Include(x => x.Koltuklar).ThenInclude(x => x.Room)
            .Where(x => x.Durum == "Taslak").OrderBy(x => x.Baslangic).ToListAsync(ct);
        var examResults = exams.Select(x => ToExamResult(x, preferences.GetValueOrDefault(x.CourseId))).ToList();
        return new { exams = examResults,
            unplaced, unplacedDetails = unplaced };
    }

    public async Task<object> GetCurrentPlanAsync(CancellationToken ct)
    {
        var exams = await db.ExamSessions.AsNoTracking()
            .Include(x => x.Course)
            .Include(x => x.Koltuklar).ThenInclude(x => x.Room)
            .OrderBy(x => x.Baslangic)
            .ToListAsync(ct);
        var courseIds = exams.Select(x => x.CourseId).Distinct().ToArray();
        var preferences = await db.ExamPreferences.AsNoTracking()
            .Where(x => courseIds.Contains(x.CourseId))
            .ToDictionaryAsync(x => x.CourseId, ct);
        var status = exams.Any(x => x.Durum == "Taslak") ? "Taslak"
            : exams.Any(x => x.Durum == "Yayında") ? "Yayında"
            : "Taslak";
        return new
        {
            exams = exams.Select(x => ToExamResult(x, preferences.GetValueOrDefault(x.CourseId))).ToList(),
            unplaced = Array.Empty<string>(),
            status
        };
    }

    public async Task<(bool Success, string Message)> PublishAsync(CancellationToken ct)
    {
        var exams = await db.ExamSessions.Include(x => x.Koltuklar).ThenInclude(x => x.Room).Where(x => x.Durum == "Taslak").ToListAsync(ct);
        if (exams.Count == 0) return (false, "Yayınlanacak taslak sınav bulunamadı.");
        var lecturerIds = await db.Courses.AsNoTracking().Where(x => exams.Select(exam => exam.CourseId).Contains(x.Id))
            .Select(x => new { x.Id, x.AkademisyenId }).ToDictionaryAsync(x => x.Id, x => x.AkademisyenId, ct);
        var otherLecturerExams = await db.ExamSessions.AsNoTracking().Include(x => x.Course)
            .Where(x => x.Durum == "Yayında").Select(x => new { lecturerId = x.Course!.AkademisyenId, x.Baslangic, x.Bitis }).ToListAsync(ct);
        for (var first = 0; first < exams.Count; first++)
        for (var second = first + 1; second < exams.Count; second++)
            if (lecturerIds.GetValueOrDefault(exams[first].CourseId) == lecturerIds.GetValueOrDefault(exams[second].CourseId) &&
                ScheduleRules.DateTimesOverlap(exams[first].Baslangic, exams[first].Bitis, exams[second].Baslangic, exams[second].Bitis))
                return (false, "Aynı akademisyenin sınavları çakışıyor; plan yayınlanmadı.");
        if (exams.Any(exam => otherLecturerExams.Any(other => lecturerIds.GetValueOrDefault(exam.CourseId) == other.lecturerId &&
            ScheduleRules.DateTimesOverlap(exam.Baslangic, exam.Bitis, other.Baslangic, other.Bitis))))
            return (false, "Akademisyen sınavı daha önce yayımlanmış bir sınavla çakışıyor; plan yayınlanmadı.");
        foreach (var exam in exams)
        {
            if (exam.Koltuklar.GroupBy(x => x.StudentId).Any(x => x.Count() != 1) ||
                exam.Koltuklar.GroupBy(x => new { x.RoomId, x.SiraNo }).Any(x => x.Count() != 1) ||
                exam.Koltuklar.GroupBy(x => x.RoomId).Any(x => x.Count() > x.First().Room!.Kapasite))
                return (false, "Koltuk veya salon kapasitesi kuralı doğrulanamadı; plan yayınlanmadı.");
        }
        var seats = exams.SelectMany(x => x.Koltuklar.Select(s => new { x.Baslangic, x.Bitis, s.StudentId }));
        foreach (var group in seats.GroupBy(x => x.StudentId))
        {
            var ordered = group.OrderBy(x => x.Baslangic).ToList();
            for (var i = 1; i < ordered.Count; i++)
                if (ScheduleRules.DateTimesOverlap(ordered[i-1].Baslangic, ordered[i-1].Bitis, ordered[i].Baslangic, ordered[i].Bitis))
                    return (false, "Öğrenci sınav çakışması bulundu; plan yayınlanmadı.");
        }
        exams.ForEach(x => x.Durum = "Yayında");
        await db.SaveChangesAsync(ct);
        return (true, "Sınav planı doğrulandı ve yayınlandı.");
    }

    private static IEnumerable<DateTime> MakeSlots(TermSettings term)
    {
        var hours = term.OturumSaatleri.Split(';', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries)
            .Select(x => x.Split('-', 2, StringSplitOptions.TrimEntries))
            .Where(x => x.Length == 2 && TimeOnly.TryParse(x[0], out _) && TimeOnly.TryParse(x[1], out _))
            .Select(x => (Start: TimeOnly.Parse(x[0]), End: TimeOnly.Parse(x[1])));
        for (var day = term.SinavBaslangic.Date; day <= term.SinavBitis.Date; day = day.AddDays(1))
        foreach (var hour in hours)
        {
            var start = day.Add(hour.Start.ToTimeSpan());
            if (start.AddMinutes(term.SinavSuresiDakika) <= day.Add(hour.End.ToTimeSpan())) yield return start;
        }
    }

    public bool IsAllowedStart(TermSettings term, DateTime startUtc) =>
        MakeSlots(term).Any(local => CampusClock.ToUtc(local) == DateTime.SpecifyKind(startUtc, DateTimeKind.Utc));

    private static bool MatchesPreference(ExamPreference? preference, DateTime localStart)
    {
        var preferredDays = PreferenceValues(preference?.TercihEdilenGun, ',');
        var preferredSessions = PreferenceValues(preference?.TercihEdilenSaat, ';');
        if (preferredDays.Length == 0 && preferredSessions.Length == 0) return false;

        var dayMatches = preferredDays.Length == 0 ||
            preferredDays.Contains(ScheduleRules.DayCode(localStart), StringComparer.Ordinal);
        var sessionMatches = preferredSessions.Length == 0 ||
            preferredSessions.Contains(localStart.ToString("HH:mm", CultureInfo.InvariantCulture), StringComparer.Ordinal);
        return dayMatches && sessionMatches;
    }

    private static string[] PreferenceValues(string? value, char separator) =>
        string.IsNullOrWhiteSpace(value)
            ? []
            : value.Split(separator, StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);

    private static object ToExamResult(ExamSession exam, ExamPreference? preference)
    {
        var localStart = CampusClock.FromUtc(exam.Baslangic);
        var preferredDays = PreferenceValues(preference?.TercihEdilenGun, ',');
        var preferredSessions = PreferenceValues(preference?.TercihEdilenSaat, ';');
        var hasStructuredPreference = preferredDays.Length > 0 || preferredSessions.Length > 0;
        return new
        {
            exam.Id,
            dersKod = exam.Course!.Kod,
            dersAd = exam.Course.Ad,
            oturum = $"{localStart:dd.MM.yyyy HH:mm}-{CampusClock.FromUtc(exam.Bitis):HH:mm}",
            salon = string.Join(", ", exam.Koltuklar.Select(s => s.Room!.Ad).Distinct()),
            ogrenciSayisi = exam.Koltuklar.Count,
            durum = exam.Durum,
            lecturerPreference = preference is null ? null : new
            {
                days = preferredDays,
                sessions = preferredSessions,
                note = preference.TercihMetni,
                matched = hasStructuredPreference ? MatchesPreference(preference, localStart) : (bool?)null
            }
        };
    }
}

