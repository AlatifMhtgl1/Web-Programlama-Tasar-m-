namespace backend.Models;

public class User
{
    public int Id { get; set; }
    public string AdSoyad { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public string Rol { get; set; } = "Ogrenci";
    public string? OgrenciNo { get; set; }
    public bool Aktif { get; set; } = true;
    public DateTime OlusturulmaTarihiUtc { get; set; } = DateTime.UtcNow;
}
