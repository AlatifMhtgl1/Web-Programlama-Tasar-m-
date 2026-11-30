namespace backend.Models;

public class ExamSession
{
    public int Id { get; set; }
    public int CourseId { get; set; }
    public Course? Course { get; set; }
    public DateTime Baslangic { get; set; }
    public DateTime Bitis { get; set; }
    public string Durum { get; set; } = "Taslak";
    public int? GozetmenId { get; set; }
    public User? Gozetmen { get; set; }
    public List<ExamSeat> Koltuklar { get; set; } = new();
}
