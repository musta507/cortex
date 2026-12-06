// Pone el icono y los datos de Cortex en Cortex.exe. electron-builder lo hace con un programa de Windows (rcedit), que fuera de
// Windows necesita «wine»; aquí se hace con una librería que funciona en cualquier sistema (así el instalador se puede montar en Railway).
const fs = require('fs'), path = require('path');
exports.default = async function (ctx) {
  if (ctx.electronPlatformName !== 'win32') return;
  const ResEdit = require('resedit'), PE = require('pe-library');
  const info = ctx.packager.appInfo, exe = path.join(ctx.appOutDir, info.productFilename + '.exe');
  const pe = PE.NtExecutable.from(fs.readFileSync(exe), { ignoreCert: true }), res = PE.NtExecutableResource.from(pe);
  const ico = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(__dirname, 'icon.ico')));
  const grupos = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, grupos.length ? grupos[0].id : 1, grupos.length ? grupos[0].lang : 1033, ico.icons.map(i => i.data));
  const [vi] = ResEdit.Resource.VersionInfo.fromEntries(res.entries);
  if (vi) {
    const v = info.version.split('.').map(n => +n || 0); while (v.length < 4) v.push(0);
    vi.setFileVersion(v[0], v[1], v[2], v[3]); vi.setProductVersion(v[0], v[1], v[2], v[3]);
    const lang = vi.getAllLanguagesForStringValues()[0] || { lang: 1033, codepage: 1200 };
    vi.setStringValues(lang, { ProductName: info.productName, FileDescription: info.productName, CompanyName: 'Cortex', LegalCopyright: 'Cortex', OriginalFilename: info.productFilename + '.exe', InternalName: info.productName, FileVersion: info.version, ProductVersion: info.version });
    vi.outputToResourceEntries(res.entries);
  }
  res.outputResource(pe);
  fs.writeFileSync(exe, Buffer.from(pe.generate()));
  console.log('  • icono y datos de Cortex puestos en', path.basename(exe));
};
