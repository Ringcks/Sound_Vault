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

            var formatFound = false;
            // Scan RIFF chunks without allocating buffers based on untrusted chunk lengths.
            for (var i = 0; i < 256 && stream.Position + 8 <= file.Length; i++)
            {
                await stream.ReadExactlyAsync(header.AsMemory(0, 8), ct);
                var size = BinaryPrimitives.ReadUInt32LittleEndian(header.AsSpan(4));
                if (size > file.Length - stream.Position) return null;
                if (header.AsSpan(0, 4).SequenceEqual("fmt "u8)) formatFound = size >= 16;
                if (header.AsSpan(0, 4).SequenceEqual("data"u8) && formatFound && size > 0) return "audio/wav";
                stream.Seek((long)size + size % 2, SeekOrigin.Current);
            }
            return null;
        }
        if (extension != ".mp3") return null;
        if (header.AsSpan(0, 3).SequenceEqual("ID3"u8))
        {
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
        var frameLength = Mp3FrameLength(header);
        var frameStart = stream.Position == 12 ? 0 : stream.Position - 4;
        return frameLength > 0 && frameStart + frameLength <= file.Length ? "audio/mpeg" : null;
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
