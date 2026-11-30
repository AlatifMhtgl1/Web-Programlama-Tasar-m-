namespace backend.Models;

public class TermSettings
{
    public int Id { get; set; } = 1;
    public string Ad { get; set; } = "2026-2027 Güz Dönemi";
    public DateTime SecimBaslangic { get; set; }
    public DateTime SecimBitis { get; set; }
    public DateTime SinavBaslangic { get; set; }
    public DateTime SinavBitis { get; set; }
    public string OturumSaatleri { get; set; } = "09:00-12:00;13:00-16:00";
    public int SinavSuresiDakika { get; set; } = 90;
}
