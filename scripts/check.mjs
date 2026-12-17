import { readFileSync, existsSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
const root = fileURLToPath(new URL('../', import.meta.url));
const pages = ['index.html','publications/index.html','projects/index.html','cv/index.html','credits/index.html','404.html'];
let refs = 0;
for (const page of pages) {
  const html = readFileSync(path.join(root,page),'utf8');
  assert(html.startsWith('<!doctype html>'),page);
  assert(html.includes('<html lang="en">'),page);
  assert.equal((html.match(/<h1[ >]/g)||[]).length,1,`${page}: one h1`);
  assert(!/YOUR_|PLACEHOLDER|Author Two|ToolAdapter|136-6185/.test(html),`${page}: no placeholders or removed private info`);
  assert(!/author[- ]provided|(?:supplied|reported) by (?:the author|Zihang Zhou)|figure supplied for reuse|not independently (?:established|confirmed)|作者提供/i.test(html), `${page}: no author-provided disclaimers`);
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length,`${page}: unique IDs`);
  for (const [, attr, url] of html.matchAll(/\b(href|src)="([^"]+)"/g)) {
    if (/^(https?:|mailto:|data:)/.test(url)) continue;
    const [pathname,hash] = url.split('#');
    let target = pathname ? (pathname.startsWith('/') ? path.join(root,pathname) : path.resolve(root,path.dirname(page),pathname)) : path.join(root,page);
    assert(target === path.resolve(root) || target.startsWith(root),`${page}: relative path outside site ${url}`);
    assert(existsSync(target),`${page}: missing ${attr} ${url}`);
    if (statSync(target).isDirectory()) target = path.join(target,'index.html');
    assert(existsSync(target),`${page}: directory has index ${url}`);
    if (hash && target.endsWith('.html')) assert(readFileSync(target,'utf8').includes(`id="${hash}"`),`${page}: missing anchor ${url}`);
    refs++;
  }
}
const papers=JSON.parse(readFileSync(path.join(root,'data/publications.json'),'utf8'));
assert.equal(papers.length,5);
for (const [id, status, kind] of [
  ['live-skill-evolution', 'Under review · ICLR 2027', 'preprint'],
  ['setupx', 'ICLR 2027', 'preprint'],
  ['workspace-bench', 'NeurIPS 2026 · Poster', 'accepted']
]) {
  const paper=papers.find(p=>p.id===id);
  assert.equal(paper.status,status,`${id}: current publication status`);
  assert.equal(paper.kind,kind,`${id}: acceptance distinction`);
  for (const page of ['index.html','publications/index.html']) {
    const card = readFileSync(path.join(root,page),'utf8').split(`id="${id}"`)[1]?.split('</article>')[0];
    assert(card?.includes(`>${status}</span>`),`${page}: ${id} status`);
  }
}
for (const p of papers) {
  assert(p.authors.includes('Zihang Zhou'));
  assert(p.statusSource);
  if (!p.image) { assert(p.url && p.pdf); continue; }
  assert(p.source && p.license);
  const png=readFileSync(path.join(root,'assets',p.image));
  assert.equal(png.subarray(1,4).toString(),'PNG',p.image);
}
const pdf=readFileSync(path.join(root,'cv/Zihang-Zhou-CV.pdf'));
assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
assert(existsSync(path.join(root,'assets/avatar.png')));
const cv=readFileSync(path.join(root,'cv/index.html'),'utf8');
assert(cv.includes('<p class="education-grades">GPA: 4.04 / 4.3 (Average Score: 92.7)</p>'), 'Grades retain the original CV wording in a plain paragraph');
assert(!cv.includes('education-metrics'), 'No oversized grade statistics');
const tex=readFileSync(path.join(root,'cv/Zihang-Zhou-CV.tex'));
assert(tex.toString().includes('Live Skill Evolution for Forecasting Agents with Delayed Outcome Feedback'), 'New paper in CV source');
assert.equal((cv.match(/Under review at <strong>ICLR 2027<\/strong>/g)||[]).length,3,'CV SetupX and Live Skill Evolution retain under-review status');
assert(cv.includes('<strong>NeurIPS 2026 (Poster)</strong>'),'CV Workspace-Bench acceptance');
assert(!cv.includes('Under review at <strong>NeurIPS 2026</strong>'),'No obsolete CV submission status');
const credits=readFileSync(path.join(root,'credits/index.html'),'utf8');
assert.deepEqual([...credits.matchAll(/<h2>(.*?)<\/h2>/g)].map(m=>m[1]), ['Publication figures'], 'Credits contain only the figure section');
const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const figureCredits = [...credits.matchAll(/<article>([\s\S]*?)<\/article>/g)].map(m=>m[1]);
const illustratedPapers = papers.filter(p=>p.image);
assert.equal(figureCredits.length, illustratedPapers.length, 'One credit per reused figure');
for (const [i,p] of illustratedPapers.entries()) {
  const credit=figureCredits[i];
  assert(credit.includes(`<h3>${escapeHtml(p.short)}</h3>`));
  assert(credit.includes(`${p.authors.map(escapeHtml).join(', ')}. <em>${escapeHtml(p.title)}</em>, ${p.year}.`), `${p.id}: ordered authors and title retained`);
  assert(credit.includes(escapeHtml(p.figure)), `${p.id}: figure credit retained`);
  const paperSource = p.version ? `https://arxiv.org/html/${p.version}` : p.url;
  assert(credit.includes(`href="${escapeHtml(paperSource)}"`), `${p.id}: paper link retained`);
  assert(credit.includes(`href="${escapeHtml(p.source)}"`), `${p.id}: original image link retained`);
  assert(credit.includes(`Rights: ${escapeHtml(p.licenseLabel || p.license)}`), `${p.id}: actual license retained`);
  assert(credit.includes('Used without substantive modification; scaled to fit the page.'), `${p.id}: modification notice retained`);
  if (p.license==='CC BY 4.0') assert(credit.includes('href="https://creativecommons.org/licenses/by/4.0/"'), `${p.id}: license terms linked`);
}
assert(credits.includes('<a class="text-link" href="./LICENSE.txt">MIT License</a>'), 'MIT notice remains accessible');
const license=readFileSync(path.join(root,'credits/LICENSE.txt'));
// Keep the complete MIT license text intact.
assert.equal(createHash('sha256').update(license).digest('hex'), '5dc0eb31986b4b2bba017d22df6688c20ae002a61b4d75fd4c4e100f60c1ed68', 'Complete MIT license is unchanged');
const publications=readFileSync(path.join(root,'publications/index.html'),'utf8');
assert(!publications.includes('undefined'), 'Optional arXiv and figure fields do not leak into links or citations');
assert(publications.includes('https://openreview.net/forum?id=8MIM9QGcap'), 'New paper links to its OpenReview record');
assert.equal(publications.match(/<section class="page-intro container">([\s\S]*?)<\/section>/)?.[1], '<h1>Publications</h1>', 'Publication introduction contains only its heading');
assert(!/data-filter=|class="filters"|publication-note|sources-note/.test(publications), 'No publication filters or explanatory notes');
assert.equal((publications.match(/class="paper-card(?: |")/g)||[]).length, 5, 'All five papers remain listed');
const home=readFileSync(path.join(root,'index.html'),'utf8');
assert(!/hero-subtitle|hero-description|Developer &amp; Researcher|LLM agents, tool learning, and evaluation\./.test(home), 'Home omits the removed subtitles');
const experienceDates = ['JUN 2026 — PRESENT', 'APR 2026 — JUN 2026', 'OCT 2025 — APR 2026', 'JUN 2025 — OCT 2025'];
for (const [name,html] of [['Home',home],['CV',cv]]) {
  const dates=[...html.matchAll(/<div class="timeline-date">([^<]+)<\/div>/g)].map(m=>m[1]);
  if (name === 'CV') assert.deepEqual(dates, ['Jun 2026 &#8211; Present', 'Apr 2026 &#8211; Jun 2026', 'Oct 2025 &#8211; Apr 2026', 'Jun 2025 &#8211; Oct 2025'], 'CV retains original date casing and en dashes');
  assert.deepEqual(dates.map(date=>date.replaceAll('&#8211;', '—').toUpperCase()), experienceDates, `${name}: both ends of experience dates include their year and agree semantically`);
}
console.log('PASS: updated CV TeX publication, plain GPA paragraph, and Home/CV date agreement.');
console.log('PASS: minimal publication heading, no filters or author-provided disclaimers, concise credits, preserved paper sources/licenses and MIT notice.');
console.log(`PASS: ${pages.length} pages, ${refs} local references, five papers and ${illustratedPapers.length} credited figures, PDF, no placeholders or removed experience.`);
