const fallbackRoadmap = (profile) => {
  const skill = profile.skill || 'Digital Skills';
  const level = profile.current_level || 'Beginner';
  const hours = Number(profile.time_per_day || 2);
  const goal = profile.income_goal || 500;

  const baseTasks = [
    `Define your ${skill} niche and target audience in ${profile.country || 'your market'}`,
    `Complete one focused ${skill} tutorial and summarize your learnings`,
    `Build a mini project and publish it on GitHub or portfolio`,
    'Create a simple service offer and pricing sheet',
    'Reach out to 5 potential clients or apply to 5 relevant roles',
    'Collect feedback and improve your offer/project',
    'Publish one proof-of-work post on social platform'
  ];

  const weekMilestones = [
    `Week 1: Foundation and clarity (${level} alignment)`,
    'Week 2: Build 2 proof-of-work projects',
    'Week 3: Start outreach and applications daily',
    'Week 4: Convert first paid work and optimize process'
  ];

  return {
    title: `${skill} Income Execution Roadmap`,
    estimated_time_to_income: hours >= 3 ? '4-8 weeks' : '8-12 weeks',
    resources: [
      `${skill} roadmap on YouTube/official docs`,
      'Free practice platforms and communities',
      'Portfolio template and case-study checklist'
    ],
    projects: [
      `${skill} starter project`,
      `${skill} client-ready project`,
      `${skill} premium portfolio case study`
    ],
    milestones: weekMilestones,
    tasks: baseTasks.map((task, index) => ({ day: `Day ${index + 1}`, task })),
    readinessHint: Math.min(95, Math.max(40, Math.round((hours * 10) + (goal / 200))))
  };
};

const fallbackOpportunities = (profile) => {
  const skill = profile.skill || 'Digital Skill';
  return {
    freelance: [
      `Offer ${skill} starter package for local businesses`,
      `Provide ${skill} optimization service on freelancing platforms`,
      `Run one-week ${skill} sprint for founders`
    ],
    projects: [
      `${skill} portfolio project solving a local market problem`,
      `${skill} automation template/productized script`,
      `${skill} case-study project with measurable KPI improvement`
    ],
    business: [
      `${skill} micro-agency in ${profile.country || 'your region'}`,
      `${skill} digital product templates`,
      `${skill} coaching/consulting service`
    ],
    portfolio: [
      'Before/after transformation case study',
      'Client simulation project with real metrics',
      'Public build-in-public progress page'
    ]
  };
};

const callOpenAI = async (systemPrompt, userPrompt) => {
  if (!process.env.OPENAI_API_KEY) return null;

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      temperature: 0.5,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ]
    })
  });

  if (!response.ok) {
    return null;
  }

  const data = await response.json();
  const raw = data.choices?.[0]?.message?.content;
  if (!raw) return null;

  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

export const generateRoadmap = async (profile) => {
  const prompt = `Generate execution roadmap JSON for: ${JSON.stringify(profile)}.
Return valid JSON with keys: title, estimated_time_to_income, resources (array), projects (array), milestones (array), tasks (array of {day, task}), readinessHint(number).`;

  const aiResult = await callOpenAI(
    'You are an execution-focused SaaS advisor. Return only minified valid JSON.',
    prompt
  );

  return aiResult || fallbackRoadmap(profile);
};

export const generateOpportunities = async (profile) => {
  const prompt = `Generate opportunities JSON for: ${JSON.stringify(profile)}.
Return valid JSON with keys: freelance(array), projects(array), business(array), portfolio(array).`;

  const aiResult = await callOpenAI(
    'You are a global income strategist. Return only valid minified JSON.',
    prompt
  );

  return aiResult || fallbackOpportunities(profile);
};
