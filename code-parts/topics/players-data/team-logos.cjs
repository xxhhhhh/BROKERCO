// Use the logo links in the existing Crawlora responses. No API key goes to the CDNs.
const fs = require('node:fs/promises');
const path = require('node:path');
const MAX_BYTES = 3 * 1024 * 1024;
const SIZE = 100;

function safeSlug(input) {
  return (
    String(input || "")
      .trim()
      .toLowerCase()
      .replace(/[\'"`]/g, "")
      .replace(/[^a-z0-9]+/gi, "-")
      .replace(/^-+|-+$/g, "") || "player"
  );
}

// The team slug belongs in the path. Only special player statuses use CSS classes.
async function playerStatus(root, team) {
  if (!team) return null;
  const slug = safeSlug(team);
  const src = '/img/skins/teams/'+slug+'.webp';
  let exists = true;
  try { await fs.access(path.join(root,src)); }
  catch (e) { if (e.code !== 'ENOENT') throw e; exists = false; }
  return {
    wrapperClassName: exists ? 'player-status' : 'player-status unknown',
    className: ['content-creator','free-agent','retired'].includes(slug) ? slug : '',
    src,
    alt: team,
  };
}

function logoUrl(team) {
  try {
    const url = new URL(team.logo_url);
    if (url.username || url.password) return;
    if (url.origin === 'https://img-cdn.hltv.org' &&
        /^\/teamlogo\/[\w.-]+\.(?:png|svg|webp|jpe?g)$/i.test(url.pathname)) return url;
    const bo3 = url.pathname.match(/^\/uploads\/team\/(\d+)\/(?:image|logo)\/[\w.-]+$/i);
    if (url.origin === 'https://files.bo3.gg' && bo3 &&
        (!team.team_id || Number(bo3[1]) === team.team_id)) return url;
  } catch { /* Missing or invalid URL. */ }
}

async function download(url, fetcher) {
  const res = await fetcher(url, {redirect:'error', signal:AbortSignal.timeout(10000)});
  if (!res.ok) throw Error('HTTP '+res.status);
  if (!/^image\/(?:png|webp|jpeg|svg\+xml)\b/i.test(res.headers.get('content-type')) ||
      Number(res.headers.get('content-length')) > MAX_BYTES) throw Error('Invalid image response');
  const chunks = [];
  let size = 0;
  for await (const chunk of res.body) {
    size += chunk.length;
    if (size > MAX_BYTES) throw Error('Image too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

// Only remove a uniform, edge-connected matte. Never erase enclosed details of the same colour.
function removeMatte(data, width, height) {
  const pixels = width * height;
  const matches = i => Math.abs(data[i*4]-data[0]) <= 8 &&
    Math.abs(data[i*4+1]-data[1]) <= 8 && Math.abs(data[i*4+2]-data[2]) <= 8;
  if (![width-1,pixels-width,pixels-1].every(matches)) throw Error('Ambiguous background');
  const queue = new Uint32Array(pixels);
  let length = 0;
  function add(i) {
    if (data[i*4+3] && matches(i)) {
      data[i*4+3] = 0;
      queue[length++] = i;
    }
  }
  for (let x=0; x<width; x++) { add(x); add(pixels-width+x); }
  for (let y=1; y<height-1; y++) { add(y*width); add(y*width+width-1); }
  if (length < (2*width+2*height-4)*0.85) throw Error('Uneven background');
  for (let n=0; n<length; n++) {
    const i = queue[n];
    if (i%width) add(i-1);
    if (i%width !== width-1) add(i+1);
    if (i >= width) add(i-width);
    if (i < pixels-width) add(i+width);
  }
}

async function squareLogo(bytes) {
  const sharp = require('sharp');
  const options = {limitInputPixels: 4096*4096, failOn:'error'};
  const meta = await sharp(bytes,options).metadata();
  if (!['svg','png','webp','jpeg'].includes(meta.format) || meta.pages > 1) throw Error('Invalid logo format');
  if (meta.format === 'svg') {
    if (/<!ENTITY|<script\b|<image\b|<foreignObject|@import|href\s*=\s*['"](?!#)|url\(\s*['"]?(?:https?:|file:|data:|\/\/)/i.test(bytes.toString())) {
      throw Error('Unsupported SVG resources');
    }
    options.density = Math.max(72, Math.ceil(72*400/Math.max(meta.width,meta.height)));
  }
  const {data,info:{width,height}} = await sharp(bytes,options)
    .resize(1024,1024,{fit:'inside',withoutEnlargement:true})
    .toColourspace('srgb').ensureAlpha().raw().toBuffer({resolveWithObject:true});
  if (!data.some((v,i)=>i%4===3 && v<8)) removeMatte(data,width,height);
  let left=width, top=height, right=-1, bottom=-1;
  for (let y=0; y<height; y++) for (let x=0; x<width; x++) {
    if (data[(y*width+x)*4+3] < 8) continue;
    left=Math.min(left,x); top=Math.min(top,y);
    right=Math.max(right,x); bottom=Math.max(bottom,y);
  }
  if (right-left<2 || bottom-top<2) throw Error('Empty logo');
  return sharp(data,{raw:{width,height,channels:4}})
    .extract({left,top,width:right-left+1,height:bottom-top+1})
    .resize(SIZE,SIZE,{fit:'contain',position:'centre',background:'#00000000'})
    .webp({lossless:true}).toBuffer();
}

async function syncTeamLogos({root,players,teams,teamKey,teamIds,fetcher=fetch}) {
  const dir = path.join(root,'img/skins/teams');
  const sources = new Map();
  for (const team of teams) {
    if (!team?.name || !team.logo_url) continue;
    const key = teamKey(team.name);
    const url = logoUrl(team);
    if (!url || !key) continue;
    if (url.hostname === 'img-cdn.hltv.org' && teamIds[key] && team.id && teamIds[key] !== team.id) continue;
    if (!sources.has(key)) sources.set(key,new Set());
    sources.get(key).add(url.href);
  }
  let saved=0, failed=0;
  const missing=[];
  for (const name of new Set(players.map(p=>p.team).filter(Boolean))) {
    if (/^(?:free agent|content creator|retired|unknown|none|n\/a|-)$/i.test(name)) continue;
    const slug = safeSlug(name);
    if (!/^[a-z0-9-]+$/.test(slug) || slug === 'player') continue;
    const urls = sources.get(teamKey(name));
    const file = path.join(dir,slug+'.webp');
    try { await fs.access(file); continue; }
    catch (e) { if (e.code !== 'ENOENT') throw e; }
    if (!urls || saved+failed >= 8) { missing.push(slug); continue; }
    let written = false;
    for (const url of [...urls].slice(0,3)) {
      try {
        const bytes = await squareLogo(await download(url,fetcher));
        await fs.mkdir(dir,{recursive:true});
        await fs.writeFile(file,bytes,{flag:'wx'});
        console.log('[team-logo]',slug,'saved',SIZE+'x'+SIZE);
        saved++;
        written = true;
        break;
      } catch (e) {
        if (e.code === 'EEXIST') { written=true; break; }
        console.warn('[team-logo]',slug,new URL(url).hostname,String(e.message).split('\n')[0].slice(0,120));
      }
    }
    if (!written) { failed++; missing.push(slug); }
  }
  if (missing.length) console.log('[team-logo] still missing:',missing.join(', '));
  return {teamLogos:saved,teamLogoErrors:failed,teamLogosMissing:missing.length};
}
module.exports = {syncTeamLogos,squareLogo,safeSlug,playerStatus};
