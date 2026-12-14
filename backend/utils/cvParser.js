const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');

const SKILL_DICTIONARY = [
  'javascript', 'typescript', 'python', 'java', 'c#', 'c++', 'php', 'go', 'rust', 'swift', 'kotlin',
  'react', 'angular', 'vue', 'svelte', 'nextjs', 'nestjs', 'node.js', 'express', 'django', 'flask', 'laravel',
  'spring', '.net', 'ruby on rails', 'flutter', 'react native',
  'mongodb', 'postgresql', 'mysql', 'sqlite', 'redis', 'firebase', 'supabase',
  'docker', 'kubernetes', 'aws', 'azure', 'gcp', 'ci/cd', 'jenkins', 'nginx',
  'git', 'github', 'gitlab',
  'html', 'css', 'tailwind', 'bootstrap', 'sass', 'scss',
  'figma', 'adobe xd', 'sketch', 'photoshop', 'illustrator', 'after effects', 'premiere pro',
  'video editing', 'video production', 'motion graphics', 'animation',
  'seo', 'sem', 'google ads', 'facebook ads', 'social media marketing', 'content marketing', 'email marketing',
  'copywriting', 'content writing', 'script writing', 'blog writing',
  'data analysis', 'excel', 'power bi', 'tableau', 'pandas', 'numpy', 'sql',
  'machine learning', 'deep learning', 'ai', 'nlp', 'tensorflow', 'pytorch',
  'wordpress', 'shopify', 'woocommerce',
  'ui/ux', 'ux research', 'wireframing', 'prototyping', 'design systems',
  'project management', 'agile', 'scrum', 'jira', 'kanban',
  'customer support', 'virtual assistance', 'data entry',
  'accounting', 'bookkeeping', 'quickbooks',
  'sales', 'lead generation', 'crm', 'hubspot', 'salesforce',
  'youtube', 'tiktok', 'instagram', 'linkedin',
];

const ROLE_DICTIONARY = [
  'developer', 'engineer', 'designer', 'marketer', 'writer', 'editor', 'manager',
  'administrator', 'analyst', 'consultant', 'specialist', 'coordinator',
  'video editor', 'content creator', 'social media manager', 'graphic designer',
  'web developer', 'mobile developer', 'data scientist', 'project manager',
  'virtual assistant', 'customer support', 'sales representative',
];

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by',
  'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did',
  'will', 'would', 'shall', 'should', 'can', 'could', 'may', 'might', 'must',
  'this', 'that', 'these', 'those', 'i', 'you', 'he', 'she', 'it', 'we', 'they',
  'my', 'your', 'his', 'her', 'its', 'our', 'their',
  'experience', 'years', 'year', 'worked', 'work', 'skills', 'skill', 'technologies',
  'proficient', 'familiar', 'knowledge', 'including', 'etc', 'related',
  'strong', 'excellent', 'good', 'great', 'best', 'ability', 'abilities',
]);

function normalizeText(text) {
  return (text || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function extractSkillsFromText(text) {
  const lower = normalizeText(text);
  const found = new Set();
  SKILL_DICTIONARY.forEach((skill) => {
    if (lower.includes(skill)) found.add(skill);
  });
  return [...found];
}

function extractRolesFromText(text) {
  const lower = normalizeText(text);
  const found = new Set();
  ROLE_DICTIONARY.forEach((role) => {
    if (lower.includes(role)) found.add(role);
  });
  // Also look for explicit title-like job titles at start of lines
  return [...found];
}

function extractKeywordsFromText(text) {
  const words = normalizeText(text).split(/[^a-z0-9#+.\-']+/).filter(Boolean);
  const freq = {};
  words.forEach((w) => {
    if (!STOP_WORDS.has(w) && w.length >= 3) {
      freq[w] = (freq[w] || 0) + 1;
    }
  });
  return Object.entries(freq)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 40)
    .map(([w]) => w);
}

function estimateExperienceYears(text) {
  const lower = normalizeText(text);
  const yearMatches = lower.match(/(\d+)\+?\s*years?/g);
  let maxYears = 0;
  if (yearMatches) {
    yearMatches.forEach((m) => {
      const n = parseInt(m.match(/\d+/)[0], 10);
      if (!isNaN(n) && n > maxYears && n < 40) maxYears = n;
    });
  }
  // Also try date ranges like 2018 - 2023
  const dateRanges = lower.match(/(\d{4})\s*[-–]\s*(\d{4})/g);
  if (dateRanges) {
    dateRanges.forEach((r) => {
      const parts = r.match(/(\d{4})/g);
      if (parts && parts.length === 2) {
        const diff = parseInt(parts[1], 10) - parseInt(parts[0], 10);
        if (diff > maxYears && diff < 40) maxYears = diff;
      }
    });
  }
  return maxYears;
}

async function extractTextFromBuffer(buffer, mimetype, originalName = '') {
  const isPdf = mimetype === 'application/pdf' || originalName.toLowerCase().endsWith('.pdf');
  const isDocx = mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    || originalName.toLowerCase().endsWith('.docx');

  if (isPdf) {
    const parsed = await pdfParse(buffer);
    return parsed.text || '';
  }
  if (isDocx) {
    const result = await mammoth.extractRawText({ buffer });
    return result.value || '';
  }
  throw new Error('Unsupported file type. Please upload a PDF or DOCX.');
}

function analyzeCvText(text) {
  const skills = extractSkillsFromText(text);
  const roles = extractRolesFromText(text);
  const keywords = extractKeywordsFromText(text);
  const experienceYears = estimateExperienceYears(text);
  return { skills, roles, keywords, experienceYears, textLength: (text || '').length };
}

function scoreJobAgainstCv(job, cvProfile) {
  if (!cvProfile || !cvProfile.skills?.length && !cvProfile.keywords?.length) {
    return { matchScore: 0, matchedSkills: [], matchedRoles: [] };
  }

  const jobText = normalizeText(
    [job.title, job.company, job.location, job.type, job.category, job.folder,
     ...(Array.isArray(job.tags) ? job.tags : []), job.description || ''].join(' ')
  );

  const matchedSkills = (cvProfile.skills || []).filter((s) => jobText.includes(s.toLowerCase()));
  const matchedRoles = (cvProfile.roles || []).filter((r) => jobText.includes(r.toLowerCase()));
  const keywordHits = (cvProfile.keywords || []).filter((k) => jobText.includes(k.toLowerCase()));

  // Weighted score: skills dominate, roles add, keyword overlap adds a bit
  let score = 0;
  score += matchedSkills.length * 18;
  score += matchedRoles.length * 10;
  score += Math.min(20, keywordHits.length * 3);

  // Bonus for exact title match against a known role
  const titleLower = (job.title || '').toLowerCase();
  if (cvProfile.roles?.some((r) => titleLower.includes(r.toLowerCase()))) {
    score += 10;
  }

  // Experience alignment bonus
  if (cvProfile.experienceYears > 0 && /senior|lead|principal|sr\./i.test(titleLower)) {
    if (cvProfile.experienceYears >= 3) score += 5;
  }

  const matchScore = Math.max(0, Math.min(100, Math.round(score)));
  return { matchScore, matchedSkills, matchedRoles, matchedKeywords: keywordHits };
}

module.exports = {
  extractTextFromBuffer,
  analyzeCvText,
  scoreJobAgainstCv,
  SKILL_DICTIONARY,
  ROLE_DICTIONARY,
};
