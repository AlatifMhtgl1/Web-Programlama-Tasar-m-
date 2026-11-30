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
        var courses = await db.Courses.Include(x => x.Kayitlar).Where(x => !publishedCourseIds.Contains(x.Id))
            .OrderByDescending(x => x.Kayitlar.Count).ToListAsync(ct);
        var published = await db.ExamSeats.Include(x => x.ExamSession).Where(x => x.ExamSession!.Durum == "Yayında")
            .Select(x => new { x.StudentId, x.RoomId, x.ExamSession!.Baslangic, x.ExamSession.Bitis }).ToListAsync(ct);
        var slots = MakeSlots(term).ToList();
        var busyStudents = new List<(int Id, DateTime Start, DateTime End)>();
        var busyRooms = new List<(int Id, DateTime Start, DateTime End)>();
        var unplaced = new List<string>();
        foreach (var course in courses)
        {
            var ids = course.Kayitlar.Select(x => x.StudentId).Distinct().ToArray();
            var placed = false;
            foreach (var localStart in slots)
            {
                var start = CampusClock.ToUtc(localStart);
                var end = start.AddMinutes(term.SinavSuresiDakika);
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
                placed = true;
                break;
            }
            if (!placed) unplaced.Add($"{course.Kod} ({ids.Length} öğrenci): Uygun saat veya salon kapasitesi bulunamadı.");
        }
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        var exams = await db.ExamSessions.AsNoTracking().Include(x => x.Course).Include(x => x.Koltuklar).ThenInclude(x => x.Room)
            .Where(x => x.Durum == "Taslak").OrderBy(x => x.Baslangic).ToListAsync(ct);
        return new { exams = exams.Select(x => new { x.Id, dersKod = x.Course!.Kod, dersAd = x.Course.Ad,
                oturum = $"{CampusClock.FromUtc(x.Baslangic):dd.MM.yyyy HH:mm}-{CampusClock.FromUtc(x.Bitis):HH:mm}",
                salon = string.Join(", ", x.Koltuklar.Select(s => s.Room!.Ad).Distinct()), ogrenciSayisi = x.Koltuklar.Count, durum = x.Durum }),
            unplaced, unplacedDetails = unplaced };
    }

    public async Task<(bool Success, string Message)> PublishAsync(CancellationToken ct)
    {
        var exams = await db.ExamSessions.Include(x => x.Koltuklar).ThenInclude(x => x.Room).Where(x => x.Durum == "Taslak").ToListAsync(ct);
        if (exams.Count == 0) return (false, "Yayınlanacak taslak sınav bulunamadı.");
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
}

