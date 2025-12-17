/**
 * index.js
 * Top 10 thiết bị rủi ro nhất hôm nay (AI Analysis)
 */

import OpenAI from 'openai';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

/**
 * MOCK DATA
 * Sau này thay bằng DB (Mongo / PostgreSQL)
 */
const devices = [
  {
    deviceId: 'PC-001',
    user: 'An',
    cpu: 'i5-8250U',
    ramGB: 8,
    os: 'Windows 10 21H2',
    softwares: ['Chrome', 'UltraViewer'],
  },
  {
    deviceId: 'PC-002',
    user: 'Bình',
    cpu: 'i7-12700',
    ramGB: 16,
    os: 'Windows 11',
    softwares: ['Chrome', 'VSCode'],
  },
  {
    deviceId: 'PC-003',
    user: 'Cường',
    cpu: 'i3-6100',
    ramGB: 4,
    os: 'Windows 10 1809',
    softwares: ['Chrome', 'TeamViewer', 'Crack Office'],
  },
  {
    deviceId: 'PC-004',
    user: 'Dũng',
    cpu: 'Ryzen 5 5600X',
    ramGB: 8,
    os: 'Windows 11',
    softwares: ['Chrome', 'AnyDesk'],
  },
  {
    deviceId: 'PC-005',
    user: 'Hà',
    cpu: 'i5-10400',
    ramGB: 8,
    os: 'Windows 10 22H2',
    softwares: ['Chrome'],
  },
  // 👉 thêm bao nhiêu device cũng được
];

/**
 * Policy công ty (rất quan trọng)
 */
const companyPolicy = {
  forbiddenSoftware: ['UltraViewer', 'TeamViewer', 'AnyDesk', 'Crack Office'],
  minRamGB: 8,
};

/**
 * Gọi ChatGPT phân tích rủi ro
 */
async function analyzeDevices(devices) {
  const prompt = `
Bạn là chuyên gia IT Security / EDR.

Nhiệm vụ:
- Phân tích danh sách thiết bị
- Chấm điểm rủi ro từ 0–100 (100 = rất nguy hiểm)
- Trả về TOP 10 thiết bị rủi ro nhất

Policy công ty:
${JSON.stringify(companyPolicy, null, 2)}

Dữ liệu thiết bị:
${JSON.stringify(devices, null, 2)}

Yêu cầu output JSON STRICT format:
{
  "topRiskDevices": [
    {
      "deviceId": "",
      "user": "",
      "riskScore": 0,
      "riskLevel": "LOW | MEDIUM | HIGH | CRITICAL",
      "issues": [],
      "recommendations": []
    }
  ]
}
`;

  const response = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    temperature: 0.2,
    messages: [
      { role: 'system', content: 'You are a professional IT security analyst.' },
      { role: 'user', content: prompt },
    ],
  });

  return JSON.parse(response.choices[0].message.content);
}

/**
 * MAIN
 */
(async () => {
  try {
    console.log('🔍 Đang phân tích rủi ro thiết bị...\n');

    const result = await analyzeDevices(devices);

    console.log('🔥 TOP THIẾT BỊ RỦI RO NHẤT HÔM NAY 🔥\n');

    result.topRiskDevices.forEach((d, index) => {
      console.log(
        `${index + 1}. ${d.deviceId} (${d.user})
   - Risk Score : ${d.riskScore}
   - Level      : ${d.riskLevel}
   - Issues     : ${d.issues.join(', ')}
   - Recommend  : ${d.recommendations.join('; ')}
`
      );
    });
  } catch (err) {
    console.error('❌ Lỗi:', err.message);
  }
})();
