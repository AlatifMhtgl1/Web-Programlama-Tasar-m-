namespace backend.Models;

public class CourseSchedule
{
    public int Id { get; set; }
    public int CourseId { get; set; }
    public Course? Course { get; set; }
    public string Gun { get; set; } = string.Empty;
    public string Baslangic { get; set; } = string.Empty;
    public string Bitis { get; set; } = string.Empty;
    public int RoomId { get; set; }
    public Room? Room { get; set; }
}
