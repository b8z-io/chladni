; Chladni for Windows: the app and the VST3.
; iscc /DAppVersion=2.4.0 chladni.iss
#define Built "..\build\Chladni_artefacts\Release"

[Setup]
AppId={{B0B5C0E7-51B8-4E0E-9D3C-6A8E2F47C1D4}
AppName=Chladni
AppVersion={#AppVersion}
AppPublisher=Another Distraction
DefaultDirName={autopf}\Chladni
DisableProgramGroupPage=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.17763
OutputDir=..\out
OutputBaseFilename=Chladni-{#AppVersion}-Setup
UninstallDisplayIcon={app}\Chladni.exe
LicenseFile=..\LICENSE
Compression=lzma2
SolidCompression=yes
WizardStyle=modern

[Files]
Source: "{#Built}\Standalone\Chladni.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#Built}\VST3\Chladni.vst3\*"; DestDir: "{commoncf64}\VST3\Chladni.vst3"; Flags: recursesubdirs ignoreversion

[Icons]
Name: "{autoprograms}\Chladni"; Filename: "{app}\Chladni.exe"

[Run]
Filename: "{app}\Chladni.exe"; Description: "Open Chladni"; Flags: nowait postinstall skipifsilent runasoriginaluser
