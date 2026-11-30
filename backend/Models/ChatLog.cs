namespace backend.Models;

public class ChatLog
{
    public int Id { get; set; }
    public int UserId { get; set; }
    public User? User { get; set; }
    public string Soru { get; set; } = string.Empty;
    public string Yanit { get; set; } = string.Empty;
    public DateTime OlusturulmaTarihiUtc { get; set; } = DateTime.UtcNow;
}
