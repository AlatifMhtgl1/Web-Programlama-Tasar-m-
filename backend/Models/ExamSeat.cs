namespace backend.Models;

public class ExamSeat
{
    public int Id { get; set; }
    public int ExamSessionId { get; set; }
    public ExamSession? ExamSession { get; set; }
    public int StudentId { get; set; }
    public User? Student { get; set; }
    public int RoomId { get; set; }
    public Room? Room { get; set; }
    public int SiraNo { get; set; }
}
