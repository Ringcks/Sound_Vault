FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY backend/SoundVault.Api/ ./
RUN dotnet publish SoundVault.Api.csproj -c Release -o /out

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
RUN mkdir -p /library/audio && chown -R app:app /library
COPY --from=build /out/ ./
USER app
ENTRYPOINT ["dotnet", "SoundVault.Api.dll"]
