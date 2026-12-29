namespace backend.Services;

public static class PasswordRules
{
    public static bool IsValid(string? password) =>
        !string.IsNullOrWhiteSpace(password) &&
        password.Length is >= 8 and <= 128 &&
        password.Count(character => !char.IsWhiteSpace(character)) >= 8 &&
        password.Any(char.IsLetter) &&
        password.Any(char.IsDigit);
}
