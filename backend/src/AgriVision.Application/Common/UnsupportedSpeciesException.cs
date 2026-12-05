namespace AgriVision.Application.Common;

public sealed class UnsupportedSpeciesException : Exception
{
    public const string Code = "UNSUPPORTED_SPECIES";

    public UnsupportedSpeciesException()
        : base("Hệ thống hiện chỉ chẩn đoán lá cà chua. Vui lòng gửi ảnh lá cà chua rõ nét.") { }
}
