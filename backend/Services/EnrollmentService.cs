using System.Data;
using System.Data.Common;
using backend.Data;
using backend.Models;
using Microsoft.EntityFrameworkCore;

namespace backend.Services;

public record OperationResult(bool Success, int StatusCode, string Message);

public class EnrollmentService(AppDbContext db)
{
    public async Task<OperationResult> EnrollAsync(int studentId, int courseId, CancellationToken cancellationToken)
    {
        var term = await db.TermSettings.FindAsync([1], cancellationToken);
        var now = CampusClock.Now;
        if (term is null || now.Date < term.SecimBaslangic.Date || now.Date > term.SecimBitis.Date)
        {
            var dates = term is null ? "" : $" {term.SecimBaslangic:dd.MM.yyyy} - {term.SecimBitis:dd.MM.yyyy}";
            return new(false, 400, $"Ders kayıt penceresi kapalı.{dates}");
        }

        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
        try
        {
            var course = await db.Courses
                .Include(x => x.Saatler)
                .Include(x => x.Kayitlar)
                .FirstOrDefaultAsync(x => x.Id == courseId, cancellationToken);

            if (course is null) return new(false, 404, "Ders bulunamadı.");
            if (course.Kayitlar.Any(x => x.StudentId == studentId)) return new(false, 409, "Bu derse zaten kayıtlısınız.");
            if (course.Kayitlar.Count >= course.Kontenjan) return new(false, 409, $"'{course.Kod}' dersinin kontenjanı dolu.");

            var currentCourses = await db.Enrollments
                .Include(x => x.Course!)
                .ThenInclude(x => x.Saatler)
                .Where(x => x.StudentId == studentId)
                .Select(x => x.Course!)
                .ToListAsync(cancellationToken);

            foreach (var currentCourse in currentCourses)
            {
                var overlap = (from newBlock in course.Saatler
                               from currentBlock in currentCourse.Saatler
                               where ScheduleRules.BlocksOverlap(newBlock, currentBlock)
                               select new { newBlock, currentBlock }).FirstOrDefault();

                if (overlap is not null)
                {
                    return new(false, 409,
                        $"Saat çakışması: {course.Kod} ({overlap.newBlock.Gun} {overlap.newBlock.Baslangic}-{overlap.newBlock.Bitis}), " +
                        $"{currentCourse.Kod} ({overlap.currentBlock.Gun} {overlap.currentBlock.Baslangic}-{overlap.currentBlock.Bitis}) ile çakışıyor.");
                }
            }

            var publishedExam = await db.ExamSessions.Include(x => x.Koltuklar).ThenInclude(x => x.Room)
                .Where(x => x.CourseId == courseId && x.Durum == "Yayında")
                .FirstOrDefaultAsync(cancellationToken);
            ExamSeat? newExamSeat = null;
            if (publishedExam is not null)
            {
                var currentExamSeats = await db.ExamSeats.Include(x => x.ExamSession)
                    .Where(x => x.StudentId == studentId && x.ExamSession!.Durum == "Yayında")
                    .Select(x => new { x.ExamSession!.Baslangic, x.ExamSession.Bitis }).ToListAsync(cancellationToken);
                if (currentExamSeats.Any(x => ScheduleRules.DateTimesOverlap(publishedExam.Baslangic, publishedExam.Bitis, x.Baslangic, x.Bitis)))
                    return new(false, 409, "Yayımlanmış sınav programında bu dersin sınavı mevcut sınavlarınızla çakışıyor; ders kaydı yapılamaz.");

                var room = publishedExam.Koltuklar.GroupBy(x => x.RoomId)
                    .Select(group => new { Room = group.First().Room!, Count = group.Count(), LastSeat = group.Max(x => x.SiraNo) })
                    .FirstOrDefault(group => group.Count < group.Room.Kapasite);
                if (room is null)
                    return new(false, 409, "Bu dersin yayımlanmış sınav salonlarında boş koltuk kalmadı; yöneticiyle iletişime geçin.");
                newExamSeat = new ExamSeat { ExamSessionId = publishedExam.Id, StudentId = studentId, RoomId = room.Room.Id, SiraNo = room.LastSeat + 1 };
            }

            db.Enrollments.Add(new Enrollment { StudentId = studentId, CourseId = courseId });
            if (newExamSeat is not null) db.ExamSeats.Add(newExamSeat);
            await db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            return new(true, 200, "Derse kayıt olundu.");
        }
        catch (DbUpdateException)
        {
            await transaction.RollbackAsync(cancellationToken);
            return new(false, 409, "Kayıt aynı anda güncellendi. Sayfayı yenileyip tekrar deneyin.");
        }
        catch (DbException)
        {
            await transaction.RollbackAsync(cancellationToken);
            return new(false, 409, "Kayıt aynı anda güncellendi. Sayfayı yenileyip tekrar deneyin.");
        }
    }

    public async Task<OperationResult> DropAsync(int studentId, int courseId, CancellationToken cancellationToken)
    {
        var term = await db.TermSettings.FindAsync([1], cancellationToken);
        var now = CampusClock.Now;
        if (term is null || now.Date < term.SecimBaslangic.Date || now.Date > term.SecimBitis.Date)
            return new(false, 400, "Ders kayıt penceresi kapalı; ders bırakılamaz.");

        var enrollment = await db.Enrollments.FirstOrDefaultAsync(
            x => x.StudentId == studentId && x.CourseId == courseId, cancellationToken);
        if (enrollment is null) return new(false, 404, "Ders kaydı bulunamadı.");

        db.Enrollments.Remove(enrollment);
        await db.SaveChangesAsync(cancellationToken);
        return new(true, 200, "Ders bırakıldı.");
    }
}
