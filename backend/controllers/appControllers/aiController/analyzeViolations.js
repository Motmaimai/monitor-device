/**
 * POLICY VIOLATION DETECTOR + AI ANALYSIS
 */

import OpenAI from 'openai';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

/**
 * MOCK DATA (giả lập 1000 device cũng OK)
 */
const devices = [
  {
    deviceId: 'PC-001',
    user: 'An',
    ramGB: 8,
    os: 'Windows 10 21H2',
    softwares: ['Chrome', 'UltraViewer'],
  },
  {
    deviceId: 'PC-002',
    user: 'Bình',
    ramGB: 16,
    os: 'Windows 11',
    softwares: ['Chrome', 'VSCode'],
  },
  {
    deviceId: 'PC-003',
    user: 'Cường',
    ramGB: 4,
    os: 'Windows 10 1809',
    softwares: ['Chrome', 'TeamViewer', 'Crack Office'],
  },
  {
    deviceId: 'PC-004',
    user: 'Dũng',
    ramGB: 8,
    os: 'Windows 11',
    softwares: ['AnyDesk'],
  },
];

/**
 * POLICY CÔNG TY
 */
const policy = {
  minRamGB: 8,
  forbiddenSoftware: ['UltraViewer', 'TeamViewer', 'AnyDesk', 'Crack Office'],
  forbiddenOS: ['Windows 10 1809'],
};

/**
 * POLICY CHECK ENGINE (KHÔNG AI)
 */
function checkPolicyViolation(device) {
  const violations = [];

  if (device.ramGB < policy.minRamGB) {
    violations.push(`RAM < ${policy.minRamGB}GB`);
  }

  if (policy.forbiddenOS.includes(device.os)) {
    violations.push(`OS không được phép: ${device.os}`);
  }

  const forbiddenApps = device.softwares.filter((s) => policy.forbiddenSoftware.includes(s));

  if (forbiddenApps.length > 0) {
    violations.push(`Phần mềm bị cấm: ${forbiddenApps.join(', ')}`);
  }

  return violations;
}

/**
 * LỌC THIẾT BỊ VI PHẠM
 */
function getPolicyViolations(devices) {
  return devices
    .map((d) => {
      const violations = checkPolicyViolation(d);
      if (violations.length === 0) return null;

      return {
        deviceId: d.deviceId,
        user: d.user,
        os: d.os,
        ramGB: d.ramGB,
        violations,
      };
    })
    .filter(Boolean);
}

/**
 * AI GIẢI THÍCH & KHUYẾN NGHỊ
 */
async function analyzeViolations(violations) {
  const prompt = `
Bạn là chuyên gia IT Security.

Danh sách thiết bị vi phạm policy công ty:
${JSON.stringify(violations, null, 2)}

Yêu cầu:
- Đánh giá mức độ vi phạm cho từng thiết bị
- Gom nhóm vi phạm (Software / OS / Hardware)
- Đề xuất hành động cụ thể

Trả về JSON STRICT:
{
  "devices": [
    {
      "deviceId": "",
      "riskLevel": "LOW | MEDIUM | HIGH | CRITICAL",
      "violationType": [],
      "summary": "",
      "recommendedActions": []
    }
  ]
}
`;

  const res = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    temperature: 0.2,
    messages: [
      { role: 'system', content: 'You are an enterprise IT security analyst.' },
      { role: 'user', content: prompt },
    ],
  });

  return JSON.parse(res.choices[0].message.content);
}

/**
 * MAIN
 */
(async () => {
  console.log('🔍 Quét thiết bị vi phạm policy...\n');

  const violations = getPolicyViolations(devices);

  if (violations.length === 0) {
    console.log('✅ Không có thiết bị vi phạm policy');
    return;
  }

  console.log(`⚠️ Phát hiện ${violations.length} thiết bị vi phạm\n`);

  const aiResult = await analyzeViolations(violations);

  console.log('🚨 DANH SÁCH VI PHẠM POLICY 🚨\n');

  aiResult.devices.forEach((d, i) => {
    console.log(
      `${i + 1}. ${d.deviceId}
   - Risk Level : ${d.riskLevel}
   - Type       : ${d.violationType.join(', ')}
   - Summary    : ${d.summary}
   - Action     : ${d.recommendedActions.join('; ')}
`
    );
  });
})();
