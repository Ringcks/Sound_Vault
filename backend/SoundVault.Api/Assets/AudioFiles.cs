using System.Buffers.Binary;

namespace SoundVault.Api.Assets;

public sealed class AudioFiles(IConfiguration config, IWebHostEnvironment host, ILogger<AudioFiles> log)
{
    public const long MaxBytes = 25 * 1024 * 1024;
    private readonly string root = Path.GetFullPath(config["AudioRoot"] ?? "App_Data/audio", host.ContentRootPath);

    // Client-supplied names are display metadata only.
    private string Location(Guid id) => Path.Combine(root, id.ToString("N"));

    public static async Task<string?> DetectAsync(IFormFile file, CancellationToken ct)
    {
        await using var stream = file.OpenReadStream();
        if (file.Length < 12) return null;
        var header = new byte[12];
        await stream.ReadExactlyAsync(header, ct);
        var extension = Path.GetExtension(file.FileName).ToLowerInvariant();
        if (extension == ".wav")
        {
            if (!header.AsSpan(0, 4).SequenceEqual("RIFF"u8) || !header.AsSpan(8).SequenceEqual("WAVE"u8))
                return null;

            if (BinaryPrimitives.ReadUInt32LittleEndian(header.AsSpan(4)) != file.Length - 8) return null;
            var alignment = 0;
            var audioFound = false;
            // Scan RIFF chunks without allocating buffers based on untrusted chunk lengths.
            for (var i = 0; i < 256 && stream.Position + 8 <= file.Length; i++)
            {
                await stream.ReadExactlyAsync(header.AsMemory(0, 8), ct);
                var size = BinaryPrimitives.ReadUInt32LittleEndian(header.AsSpan(4));
                if (size > file.Length - stream.Position) return null;
                if (header.AsSpan(0, 4).SequenceEqual("fmt "u8))
                {
                    if (size < 16 || alignment != 0) return null;
                    var fmt = new byte[16];
                    await stream.ReadExactlyAsync(fmt, ct);
                    var encoding = BinaryPrimitives.ReadUInt16LittleEndian(fmt);
                    var channels = BinaryPrimitives.ReadUInt16LittleEndian(fmt.AsSpan(2));
                    var rate = BinaryPrimitives.ReadUInt32LittleEndian(fmt.AsSpan(4));
                    var bits = BinaryPrimitives.ReadUInt16LittleEndian(fmt.AsSpan(14));
                    if (encoding is not (1 or 3 or 65534) || channels is < 1 or > 32 ||
                        rate is < 1000 or > 768000 || bits is not (8 or 16 or 24 or 32 or 64)) return null;
                    alignment = channels * bits / 8;
                    if (BinaryPrimitives.ReadUInt16LittleEndian(fmt.AsSpan(12)) != alignment ||
                        BinaryPrimitives.ReadUInt32LittleEndian(fmt.AsSpan(8)) != rate * alignment) return null;
                    size -= 16;
                }
                else if (header.AsSpan(0, 4).SequenceEqual("data"u8))
                {
                    if (alignment == 0 || size == 0 || size % alignment != 0) return null;
                    audioFound = true;
                }
                stream.Seek((long)size + size % 2, SeekOrigin.Current);
            }
            return audioFound && stream.Position == file.Length ? "audio/wav" : null;
        }
        if (extension != ".mp3") return null;
        if (header.AsSpan(0, 3).SequenceEqual("ID3"u8))
        {
            if (header[3] is < 2 or > 4) return null;
            var size = 0;
            for (var i = 6; i < 10; i++)
            {
                if (header[i] > 127) return null;
                size = (size << 7) | header[i];
            }
            if (size + 14 > file.Length) return null;
            stream.Position = size + 10;
            await stream.ReadExactlyAsync(header.AsMemory(0, 4), ct);
        }
        var position = stream.Position == 12 ? 0 : stream.Position - 4;
        for (var frames = 0; frames < 200000; frames++)
        {
            var length = Mp3FrameLength(header);
            if (length <= 0 || position + length > file.Length) return null;
            position += length;
            if (position == file.Length) return "audio/mpeg";
            if (position + 4 > file.Length) return null;
            stream.Position = position;
            await stream.ReadExactlyAsync(header.AsMemory(0, 4), ct);
            if (file.Length - position == 128 && header.AsSpan(0, 3).SequenceEqual("TAG"u8)) return "audio/mpeg";
        }
        return null;
    }

    private static int Mp3FrameLength(byte[] header)
    {
        // MPEG sync and Layer III bits. Reject reserved fields and free-format frames.
        if (header[0] != 255 || (header[1] & 0xe6) != 0xe2) return 0;
        var version = (header[1] >> 3) & 3;
        var bitrate = header[2] >> 4;
        var sample = (header[2] >> 2) & 3;
        if (version == 1 || bitrate is 0 or 15 || sample == 3) return 0;
        ReadOnlySpan<int> rates = version == 3
            ? [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
            : [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
        ReadOnlySpan<int> frequencies = [44100, 48000, 32000];
        var frequency = frequencies[sample] / (version == 3 ? 1 : version == 2 ? 2 : 4);
        var padding = (header[2] >> 1) & 1;
        return (version == 3 ? 144000 : 72000) * rates[bitrate] / frequency + padding;
    }

    public async Task WriteAsync(Guid id, IFormFile file, CancellationToken ct)
    {
        Directory.CreateDirectory(root);
        var output = new FileStream(Location(id), FileMode.CreateNew, FileAccess.Write, FileShare.None,
            81920, FileOptions.Asynchronous);
        try
        {
            await using (output) await file.CopyToAsync(output, ct);
        }
        catch
        {
            Remove(id);
            throw;
        }
    }

    public FileStream Open(Guid id) => new(Location(id), FileMode.Open, FileAccess.Read,
        FileShare.Read | FileShare.Delete, 81920, FileOptions.Asynchronous);

    public void Remove(Guid id)
    {
        try { File.Delete(Location(id)); }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            log.LogError(ex, "Audio cleanup required for {AssetId}", id);
        }
    }
}
