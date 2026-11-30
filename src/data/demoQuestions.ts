import type { ImageAssetRecord, QuestionDefinition, QuestionId } from '../types/editor';
import { createDefaultEditParams, fetchImageAsBlob } from '../utils/imageProcessor';

export const DEMO_IMAGE_PATHS = {
  essayCampus: '/src/assets/images/essay_campus_transit_1795415760525.jpg',
  mathQ1: '/src/assets/images/math_handwritten_q1_1795415759295.jpg',
  mathQ2: '/src/assets/images/math_handwritten_q2_1795415898106.jpg',
  mathQ3: '/src/assets/images/math_handwritten_q3_1795415763698.jpg',
} as const;

export const DEMO_ASSET_IDS = {
  essayCampus: 'demo-essay-campus-01',
  essayChart: 'demo-essay-chart-02',
  mathQ1: 'demo-math-q1-01',
  mathQ2: 'demo-math-q2-02',
  mathQ3: 'demo-math-q3-03',
} as const;

export const QUESTIONS: Record<QuestionId, QuestionDefinition> = {
  essay: {
    id: 'essay',
    tabLabel: '测试题 A · 论文作答',
    numberLabel: '第 1 题',
    typeLabel: '论述题',
    points: 30,
    courseName: '城乡规划与可持续发展 · 2026 秋季期中测评',
    title: '高校校园慢行交通微循环与空间冲突优化分析',
    promptBlocks: [
      '请结合你在校园内的实地调研照片或空间布局示意图，分析当前高校教学区主干道在上下课高峰期存在的步行与非机动车道流线冲突问题，并从路权分配、节点缓行设计及绿色微循环组织三个维度，提出具有可操作性的改造建议。',
    ],
    submissionTip:
      '已预置 2 张跨段落分布的调研图片（图 1 为右侧环绕，图 2 为独占一行大图），便于直接对比测试 4 种跨文字/跨大图排序优化方案。',
  },
  math: {
    id: 'math',
    tabLabel: '测试题 B · 数学手写作答',
    numberLabel: '第 2 题',
    typeLabel: '计算与证明题',
    points: 40,
    courseName: '高等数学（上）与线性代数综合测评',
    title: '微积分计算、雅可比矩阵链式法则及曲边区域面积求解',
    promptBlocks: [
      '请在白纸或答题纸上清晰手写以下 3 个小问的完整推导与证明过程，拍照后按小问顺序上传。提交前请核对每张照片的方向是否端正、是否裁去无关桌面背景，并确认公式清晰可辨。',
    ],
    subQuestions: [
      {
        label: '(1)',
        text: '求极限 lim(x→0) (e^(2x) - 1) / x，并利用牛顿-莱布尼茨公式计算定积分 ∫[0, 3] (3x² + 4x - 1) dx。',
      },
      {
        label: '(2)',
        text: '设多元函数 f: Rⁿ → Rᵐ 与 g: Rᵖ → Rⁿ 均可微，令 u = g(x), y = f(u)，证明复合函数雅可比矩阵满足链式法则 J_(f∘g)(x) = J_f(g(x)) · J_g(x)。',
      },
      {
        label: '(3)',
        text: '画出函数 f(x) = eˣ - 1 与 g(x) = sin(x) 在区间 [0, π/2] 上的示意图，并求两曲线在该区间所围成平面区域的面积。',
      },
    ],
    submissionTip:
      '已为您预置 3 张模拟手写答题照（其中第 2 张模拟横屏未旋转），可测试组内拖拽排序、拆分为独立大图跨段落排序，以及 90° 旋转与自由裁切。',
  },
};

export function createInitialEssayDocJson(): Record<string, unknown> {
  return {
    type: 'doc',
    content: [
      {
        type: 'heading',
        attrs: { level: 3, textAlign: 'left' },
        content: [{ type: 'text', text: '一、校园主干道慢行交通现状与核心冲突' }],
      },
      {
        type: 'answerImage',
        attrs: {
          assetId: DEMO_ASSET_IDS.essayCampus,
          wrapMode: 'float-right',
          align: 'center',
          displayWidth: 340,
          caption: '图 1：信息科学大楼与图书馆间慢行绿廊及自行车专用道实拍',
        },
      },
      {
        type: 'paragraph',
        attrs: { textAlign: 'left' },
        content: [
          {
            type: 'text',
            text: '在当前综合型高校校园中，教学楼组团、图书馆与学生宿舍区之间往往依赖少数主干走廊串联。每逢课间 15 分钟换课高峰，步行人流与共享单车、电动自行车在有限的道路断面上高度交织。如右图实地调研所示，尽管信息科学大楼与图书馆之间已通过行道树绿化带对步行广场与自行车专用道进行了物理隔离，但在交叉口衔接处及共享单车停放区出入口，仍存在明显的“慢行抢道”与瞬时拥堵现象。',
          },
        ],
      },
      {
        type: 'paragraph',
        attrs: { textAlign: 'left' },
        content: [
          {
            type: 'text',
            text: '具体而言，核心冲突集中体现在三个层面：其一，单向非机动车道在高峰潮汐车流下宽度不足，部分骑行者越线驶入步行石材铺装区；其二，共享单车集中停放点紧邻教学楼入口，取还车溢出占用通行有效断面；其三，路口缺少清晰的视觉减速提示与次级分流支路，导致所有跨区流量被迫汇入单一主轴。',
          },
        ],
      },
      {
        type: 'heading',
        attrs: { level: 3, textAlign: 'left' },
        content: [{ type: 'text', text: '二、课间高峰人车潮汐流量的实测分析' }],
      },
      {
        type: 'paragraph',
        attrs: { textAlign: 'left' },
        content: [
          {
            type: 'text',
            text: '通过对连续 5 个工作日的断面计数调研可以发现，上午 9:45–10:05 及 11:45–12:10 为校园慢行交通的双高峰窗口。在此时段内，非机动车瞬时断面流量达到平峰期的 3.4 倍，且呈现高度单向潮汐特征（由教学楼组团指向食堂与宿舍区），与逆向前往图书馆的步行人流在转弯节点形成高频冲突点。',
          },
        ],
      },
      {
        type: 'answerImage',
        attrs: {
          assetId: DEMO_ASSET_IDS.essayChart,
          wrapMode: 'block',
          align: 'center',
          displayWidth: 560,
          caption: '图 2：教学区主干道分时段步行与非机动车流量冲突实测图',
        },
      },
      {
        type: 'heading',
        attrs: { level: 3, textAlign: 'left' },
        content: [{ type: 'text', text: '三、校园绿色微循环改造建议' }],
      },
      {
        type: 'paragraph',
        attrs: { textAlign: 'left' },
        content: [
          {
            type: 'text',
            text: '1. 弹性潮汐路权与缓冲带设置：',
            marks: [{ type: 'bold' }],
          },
          {
            type: 'text',
            text: '在课间高峰时段，结合地面彩色透水铺装和可移动柔性柱，明晰人车边界；在转弯视线盲区设置广角镜与震荡减速标线，将骑行速度引导至 12 km/h 以下。',
          },
        ],
      },
      {
        type: 'paragraph',
        attrs: { textAlign: 'left' },
        content: [
          {
            type: 'text',
            text: '2. 化整为零的微循环停放与支路织补：',
            marks: [{ type: 'bold' }],
          },
          {
            type: 'text',
            text: '将大型集中式单车停放区拆分为嵌入绿地边角的“口袋停车位”，同时打通建筑底层架空层与次级林荫步道，形成多路径步行微循环网络，有效分流主干道压力。',
          },
        ],
      },
    ],
  };
}

export function createInitialMathDocJson(): Record<string, unknown> {
  return {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        attrs: { textAlign: 'left' },
        content: [
          {
            type: 'text',
            text: '以下为本题 (1)(2)(3) 小问的完整手写计算与证明过程照片。说明：第 (2) 问拍摄时手机横屏，可点击图片工具栏“旋转 90°”快速纠偏；可直接在图片组内「调整顺序」，或点击「拆分为独立图片」体验跨大段文字与多张大图排序。',
          },
        ],
      },
      {
        type: 'imageGroup',
        attrs: {
          groupId: 'demo-math-group-1',
          assetIds: [
            DEMO_ASSET_IDS.mathQ1,
            DEMO_ASSET_IDS.mathQ2,
            DEMO_ASSET_IDS.mathQ3,
          ],
          title: '手写推导过程照片组',
        },
      },
      {
        type: 'paragraph',
        attrs: { textAlign: 'left' },
        content: [
          {
            type: 'text',
            text: '最终结果汇总：(1) 极限为 2，定积分结果为 42；(2) 雅可比矩阵链式法则证毕；(3) 曲线所围区域面积 A = e^(π/2) - π/2 - 2 ≈ 1.239。',
          },
        ],
      },
    ],
  };
}

/**
 * Generates a clean academic research chart PNG Blob via Canvas for Essay Figure 2,
 * giving Question A two real images separated by multiple long paragraphs.
 */
async function generateEssayChartBlob(): Promise<{
  blob: Blob;
  width: number;
  height: number;
}> {
  const width = 960;
  const height = 560;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Clean paper background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Subtle frame
  ctx.strokeStyle = '#E5E7EB';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, height - 2);

  // Title & subtitle
  ctx.fillStyle = '#111827';
  ctx.font = '600 24px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText('教学区主干道分时段慢行交通流量监测（人/15分钟）', 48, 56);

  ctx.fillStyle = '#6B7280';
  ctx.font = '400 15px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText('样本来源：信息科学大楼—图书馆断面 5 日均值实测数据', 48, 86);

  // Legend
  const legendY = 78;
  ctx.fillStyle = '#2563EB';
  ctx.fillRect(650, legendY - 12, 16, 12);
  ctx.fillStyle = '#374151';
  ctx.font = '500 14px "PingFang SC", sans-serif';
  ctx.fillText('非机动车流量', 674, legendY - 1);

  ctx.fillStyle = '#93C5FD';
  ctx.fillRect(790, legendY - 12, 16, 12);
  ctx.fillStyle = '#374151';
  ctx.fillText('步行人流量', 814, legendY - 1);

  // Chart area
  const chartLeft = 86;
  const chartTop = 128;
  const chartW = 816;
  const chartH = 330;

  // Grid lines & Y-axis labels
  const maxVal = 600;
  ctx.strokeStyle = '#F3F4F6';
  ctx.lineWidth = 1.5;
  ctx.font = '400 13px monospace';
  for (let i = 0; i <= 5; i++) {
    const val = (maxVal / 5) * i;
    const y = chartTop + chartH - (i / 5) * chartH;
    ctx.beginPath();
    ctx.moveTo(chartLeft, y);
    ctx.lineTo(chartLeft + chartW, y);
    ctx.stroke();
    ctx.fillStyle = '#6B7280';
    ctx.textAlign = 'right';
    ctx.fillText(String(val), chartLeft - 14, y + 4);
  }

  // Axes
  ctx.strokeStyle = '#D1D5DB';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(chartLeft, chartTop + chartH);
  ctx.lineTo(chartLeft + chartW, chartTop + chartH);
  ctx.stroke();

  const slots = [
    { label: '08:00', bike: 290, walk: 360 },
    { label: '09:50 (高峰)', bike: 520, walk: 470, peak: true },
    { label: '11:00', bike: 160, walk: 210 },
    { label: '11:55 (高峰)', bike: 560, walk: 510, peak: true },
    { label: '14:00', bike: 260, walk: 310 },
    { label: '15:50', bike: 380, walk: 340 },
    { label: '17:30', bike: 440, walk: 410 },
  ];

  const groupW = chartW / slots.length;
  const barW = 28;

  slots.forEach((s, idx) => {
    const centerX = chartLeft + groupW * idx + groupW / 2;

    // Highlight peak column backdrop
    if (s.peak) {
      ctx.fillStyle = 'rgba(239, 246, 255, 0.9)';
      ctx.fillRect(centerX - 42, chartTop, 84, chartH);
    }

    const bikeH = (s.bike / maxVal) * chartH;
    const walkH = (s.walk / maxVal) * chartH;

    // Bike bar
    ctx.fillStyle = '#2563EB';
    ctx.fillRect(centerX - barW - 4, chartTop + chartH - bikeH, barW, bikeH);

    // Walk bar
    ctx.fillStyle = '#93C5FD';
    ctx.fillRect(centerX + 4, chartTop + chartH - walkH, barW, walkH);

    // Values on top
    ctx.fillStyle = '#1E3A8A';
    ctx.font = '500 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(s.bike), centerX - barW / 2 - 4, chartTop + chartH - bikeH - 6);
    ctx.fillStyle = '#3B82F6';
    ctx.fillText(String(s.walk), centerX + barW / 2 + 4, chartTop + chartH - walkH - 6);

    // X label
    ctx.fillStyle = s.peak ? '#1D4ED8' : '#4B5563';
    ctx.font = s.peak
      ? '600 13px "PingFang SC", sans-serif'
      : '400 13px "PingFang SC", sans-serif';
    ctx.fillText(s.label, centerX, chartTop + chartH + 26);
  });

  // Footer note
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9CA3AF';
  ctx.font = '400 13px "PingFang SC", sans-serif';
  ctx.fillText(
    '注：浅蓝色底纹标注为课间 15 分钟潮汐拥堵高发窗口（冲突系数 > 0.72）。',
    48,
    522
  );

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to generate chart blob'))),
      'image/png'
    );
  });
  return { blob, width, height };
}

export async function seedDemoAssets(): Promise<ImageAssetRecord[]> {
  const now = Date.now();
  const specs: Array<{
    id: string;
    name: string;
    url: string;
    initialBakeRotationDeg?: number;
  }> = [
    {
      id: DEMO_ASSET_IDS.essayCampus,
      name: '校园慢行绿廊实地调研图.jpg',
      url: DEMO_IMAGE_PATHS.essayCampus,
      initialBakeRotationDeg: 0,
    },
    {
      id: DEMO_ASSET_IDS.mathQ1,
      name: '手写解答_第1问_极限与定积分.jpg',
      url: DEMO_IMAGE_PATHS.mathQ1,
      initialBakeRotationDeg: 0,
    },
    {
      id: DEMO_ASSET_IDS.mathQ2,
      name: '手写解答_第2问_雅可比矩阵证明.jpg',
      url: DEMO_IMAGE_PATHS.mathQ2,
      initialBakeRotationDeg: -90,
    },
    {
      id: DEMO_ASSET_IDS.mathQ3,
      name: '手写解答_第3问_曲线面积与草图.jpg',
      url: DEMO_IMAGE_PATHS.mathQ3,
      initialBakeRotationDeg: 0,
    },
  ];

  const [fetched, chartData] = await Promise.all([
    Promise.all(
      specs.map(async (spec, idx): Promise<ImageAssetRecord> => {
        const { blob, width, height } = await fetchImageAsBlob(
          spec.url,
          spec.initialBakeRotationDeg ?? 0
        );
        return {
          id: spec.id,
          name: spec.name,
          mimeType: blob.type || 'image/jpeg',
          originalBlob: blob,
          originalWidth: width,
          originalHeight: height,
          processedBlob: blob,
          processedWidth: width,
          processedHeight: height,
          editParams: createDefaultEditParams(),
          status: 'ready',
          progress: 100,
          createdAt: now + idx,
        };
      })
    ),
    generateEssayChartBlob(),
  ]);

  const chartRecord: ImageAssetRecord = {
    id: DEMO_ASSET_IDS.essayChart,
    name: '主干道分时段慢行流量实测图.png',
    mimeType: 'image/png',
    originalBlob: chartData.blob,
    originalWidth: chartData.width,
    originalHeight: chartData.height,
    processedBlob: chartData.blob,
    processedWidth: chartData.width,
    processedHeight: chartData.height,
    editParams: createDefaultEditParams(),
    status: 'ready',
    progress: 100,
    createdAt: now + 10,
  };

  return [...fetched, chartRecord];
}
