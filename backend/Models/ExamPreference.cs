namespace backend.Models;

public class ExamPreference
{
    public int Id { get; set; }
    public int CourseId { get; set; }
    public Course? Course { get; set; }
    public int LecturerId { get; set; }
    public User? Lecturer { get; set; }
    public string? TercihEdilenGun { get; set; }
    public string? TercihEdilenSaat { get; set; }
    public string TercihMetni { get; set; } = string.Empty;
    public DateTime GuncellenmeTarihiUtc { get; set; } = DateTime.UtcNow;
}
