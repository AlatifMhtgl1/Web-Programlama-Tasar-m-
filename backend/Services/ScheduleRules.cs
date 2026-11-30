using System.Globalization;
using backend.Models;

namespace backend.Services;

public static class ScheduleRules
{
    public static bool TryReadTime(string value, out TimeOnly time) =>
        TimeOnly.TryParse(value, CultureInfo.InvariantCulture, DateTimeStyles.None, out time);

    public static bool BlocksOverlap(CourseSchedule first, CourseSchedule second)
    {
        if (!string.Equals(NormalizeDay(first.Gun), NormalizeDay(second.Gun), StringComparison.Ordinal)) return false;
        if (!TryReadTime(first.Baslangic, out var firstStart) ||
            !TryReadTime(first.Bitis, out var firstEnd) ||
            !TryReadTime(second.Baslangic, out var secondStart) ||
            !TryReadTime(second.Bitis, out var secondEnd)) return false;

        return firstStart < secondEnd && secondStart < firstEnd;
    }

    public static bool DateTimesOverlap(DateTime firstStart, DateTime firstEnd, DateTime secondStart, DateTime secondEnd) =>
        firstStart < secondEnd && secondStart < firstEnd;

    public static string NormalizeDay(string day)
    {
        var value = day.Trim().ToLowerInvariant();
        return value switch
        {
            "pzt" or "pazartesi" => "Pzt",
            "sal" or "salı" or "sali" => "Sal",
            "çar" or "car" or "çarşamba" or "carsamba" => "Car",
            "per" or "perşembe" or "persembe" => "Per",
            "cum" or "cuma" => "Cum",
            "cts" or "cumartesi" => "Cts",
            "paz" or "pazar" => "Paz",
            _ => string.Empty
        };
    }

    public static string DayCode(DateTime date) => date.DayOfWeek switch
    {
        DayOfWeek.Monday => "Pzt",
        DayOfWeek.Tuesday => "Sal",
        DayOfWeek.Wednesday => "Car",
        DayOfWeek.Thursday => "Per",
        DayOfWeek.Friday => "Cum",
        DayOfWeek.Saturday => "Cts",
        _ => "Paz"
    };
}
