using System.Security.Claims;
using backend.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace backend.Controllers;

[ApiController, Route("api/[controller]"), Authorize(Roles = "Ogrenci")]
public class ExamsController(AppDbContext db) : ControllerBase
{
    [HttpGet("my")]
    public async Task<IActionResult> GetMyExams(CancellationToken cancellationToken)
    {
        var id = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var seats = await db.ExamSeats.AsNoTracking().Include(x => x.ExamSession).ThenInclude(x => x!.Course)
            .Include(x => x.Room)
            .Where(x => x.StudentId == id && x.ExamSession!.Durum == "Yayında")
            .OrderBy(x => x.ExamSession!.Baslangic).ToListAsync(cancellationToken);
        return Ok(seats.Select(x => new
        {
            id = x.ExamSessionId, dersKod = x.ExamSession!.Course!.Kod, dersAd = x.ExamSession.Course.Ad,
            tarih = backend.Services.CampusClock.FromUtc(x.ExamSession!.Baslangic).ToString("dd.MM.yyyy"),
            saat = $"{backend.Services.CampusClock.FromUtc(x.ExamSession.Baslangic):HH:mm} - {backend.Services.CampusClock.FromUtc(x.ExamSession.Bitis):HH:mm}",
            salon = x.Room!.Ad, salonlar = x.Room.Ad, siraNo = x.SiraNo
        }));
    }
}
