using System.Security.Claims;
using backend.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using backend.Services;

namespace backend.Controllers;

[ApiController, Route("api/[controller]"), Authorize]
public class CoursesController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> GetCourses(CancellationToken cancellationToken)
    {
        var id = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var student = User.IsInRole("Ogrenci");
        var courses = await db.Courses.AsNoTracking()
            .Include(x => x.Akademisyen).Include(x => x.Saatler).ThenInclude(x => x.Room)
            .Include(x => x.Kayitlar).OrderBy(x => x.Kod).ToListAsync(cancellationToken);
        var term = await db.TermSettings.AsNoTracking().FirstOrDefaultAsync(cancellationToken);
        var now = backend.Services.CampusClock.Now.Date;
        var open = term is not null && now >= term.SecimBaslangic.Date && now <= term.SecimBitis.Date;
        return Ok(new
        {
            enrollmentOpen = open,
            termInfo = term is null ? "Dönem tanımlanmamış" : $"{term.Ad} · kayıt {term.SecimBaslangic:dd.MM.yyyy} – {term.SecimBitis:dd.MM.yyyy}",
            courses = courses.Select(c => new
            {
                c.Id, c.Kod, c.Ad, akademisyen = c.Akademisyen?.AdSoyad ?? "Atanmadı", c.Kontenjan,
                kayitliSayisi = c.Kayitlar.Count, kayitliMi = student && c.Kayitlar.Any(k => k.StudentId == id),
                saatler = c.Saatler.Select(s => new { Gun = ScheduleRules.NormalizeDay(s.Gun), s.Baslangic, s.Bitis, derslik = s.Room?.Ad ?? "-" })
            })
        });
    }
}
