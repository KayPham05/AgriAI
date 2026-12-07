namespace AgriVision.Application.Common;

public static class TomatoDiagnosisScope
{
    private static readonly string[] ClassNames =
    [
        "Ca_chua___Chay_la_som", "Ca_chua___Dom_la_Septoria", "Ca_chua___Dom_muc_tieu",
        "Ca_chua___Dom_vi_khuan", "Ca_chua___Khoe_manh", "Ca_chua___Moc_la",
        "Ca_chua___Moc_suong", "Ca_chua___Nhen_do", "Ca_chua___Virus_kham_la",
        "Ca_chua___Virus_xoan_vang_la"
    ];

    public static IReadOnlyList<string> Names => ClassNames;

    // A successful FastAPI response must only carry tomato classes; rejection arrives as a coded 422 instead.
    public static void EnsureAiContract(int index, string? className)
    {
        if (index is < 0 or >= 10 || className != ClassNames[index])
            throw new InvalidAiResponseException("AI class index/name does not match the tomato contract.");
    }

    public static void EnsureSupported(int? index, string? className)
    {
        // A tomato index paired with any other name is a broken mapping, not a user-facing rejection.
        if (index is >= 0 and < 10)
        {
            if (className != ClassNames[index.Value])
                throw new InvalidAiResponseException("AI class index/name does not match the supported tomato mapping.");
            return;
        }

        var isOtherSpecies = className?.Contains("___", StringComparison.Ordinal) == true &&
            !className.StartsWith("Ca_chua___", StringComparison.Ordinal);
        if (index == ClassNames.Length || isOtherSpecies)
            throw new UnsupportedSpeciesException();

        throw new InvalidAiResponseException("AI class index/name does not match the supported tomato mapping.");
    }
}
