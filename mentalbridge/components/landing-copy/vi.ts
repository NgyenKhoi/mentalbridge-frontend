import { CRISIS_SUPPORT_CONTENT } from '../crisis-support/crisis-support-content'

const breathingCueEn = {
  kicker: 'A QUIET MOMENT',
  label: 'BREATHE SLOWLY',
  inhale: 'Inhale gently',
  exhale: 'Exhale softly',
  question: 'Find your calm.',
}

export const landingCopyVi = {
  page: {
    skipLink: 'Bỏ qua đến nội dung chính',
  },
  header: {
    navLabel: 'Điều hướng chính',
    community: 'Cộng đồng',
    journey: 'Hành trình',
    features: 'Tính năng',
    risk: 'Cách đọc kết quả',
    help: 'Tôi cần hỗ trợ ngay',
    login: 'Đăng nhập',
    register: 'Bắt đầu miễn phí',
    opening: 'Đang mở không gian…',
    openMenu: 'Mở menu',
    closeMenu: 'Đóng menu',
    adminWorkspace: 'Vào trang quản trị',
    specialistWorkspace: 'Vào trang chuyên gia',
    userWorkspace: 'Vào không gian của bạn',
  },
  hero: {
    topics: [
      {
        label: 'Lo âu',
        eyebrow: 'Lắng nghe điều đang diễn ra',
        title: 'Bạn có đang\nổn không?',
        description: 'Nhận diện cảm xúc và tìm đúng sự hỗ trợ khi bạn cần.',
      },
      {
        label: 'Giá trị bản thân',
        eyebrow: 'Bạn vẫn luôn đủ đầy',
        title: 'Nhẹ nhàng hơn với chính mình.',
        description:
          'Ghi lại cảm xúc, nhìn thấy tiến triển và xây dựng lòng trắc ẩn với bản thân mỗi ngày.',
      },
      {
        label: 'Các mối quan hệ',
        eyebrow: 'Kết nối bằng sự thấu hiểu',
        title: 'Hiểu mình để gần nhau hơn.',
        description:
          'Nhận diện điều khó nói và xem chuyên gia theo lĩnh vực bạn quan tâm khi cần một người đồng hành.',
      },
      {
        label: 'Căng thẳng',
        eyebrow: 'Chậm lại một nhịp',
        title: 'Tìm lại khoảng thở bình yên.',
        description:
          'Những bài tập ngắn và tài nguyên tự chăm sóc giúp bạn trở về với hiện tại.',
      },
      {
        label: 'Sang chấn',
        eyebrow: 'Một không gian riêng tư',
        title: 'Bạn không cần đi qua một mình.',
        description:
          'MentalBridge giúp bạn nhìn lại điều đang trải qua và xem các lựa chọn hỗ trợ tiếp theo.',
      },
      {
        label: 'Kiệt sức',
        eyebrow: 'Lắng nghe cơ thể và tâm trí',
        title: 'Nghỉ ngơi cũng là một bước tiến.',
        description:
          'Theo dõi những thay đổi nhỏ để nhận ra khi nào bạn cần chậm lại và tìm sự hỗ trợ.',
      },
    ],
    topicsLabel: 'Chọn chủ đề bạn đang quan tâm',
    start: 'Bắt đầu sàng lọc miễn phí',
    journeyLink: 'Xem 14 ngày cùng Mầm',
    trustLabel: 'Thông tin nền tảng',
    trust: [
      { value: 'PHQ-9', label: 'sàng lọc trải nghiệm 14 ngày gần đây' },
      { value: 'Tự chủ', label: 'truy cập theo nhu cầu' },
      { value: 'Ẩn danh', label: 'khi bạn cần riêng tư' },
    ],
  },
  showcase: {
    eyebrow: 'Bạn sẽ trải nghiệm điều gì',
    title: 'Web này giúp bạn hiểu và chăm sóc chính mình ra sao?',
    intro:
      'Không phải một bảng câu hỏi lạnh lùng. MentalBridge trò chuyện, lắng nghe nhật ký của bạn, và âm thầm theo dõi để đúng lúc đưa ra gợi ý phù hợp, từ một bài tập thở nhỏ đến một chuyên gia thật sự.',
    streakBadgeTitle: '7 ngày liên tiếp',
    streakBadgeValue: 'Đã ghi nhật ký',
    scoreBadgeTitle: 'Điểm PHQ-9',
    scoreBadgeValue: 'Giảm 30% sau 1 tháng',
    chatLabel: 'Trò chuyện cùng AI',
    chatQuestion: 'Hôm nay bạn cảm thấy thế nào?',
    chatAnswer: 'Mình khá mệt, ngủ không ngon mấy ngày nay.',
    chatReply:
      'Cảm ơn bạn đã chia sẻ. Mình gợi ý một bài tập thở 3 phút trước khi ngủ nhé?',
    signalsLabel: 'Tín hiệu đang được nhận diện',
    signals: ['Mất ngủ', 'Căng thẳng'],
    suggestionLabel: 'Gợi ý nhẹ nhàng',
    suggestion: 'Bài thở 3 phút trước khi ngủ',
    journalLabel: 'Nhật ký cảm xúc',
    journalStreak: '🔥 Chuỗi 7 ngày viết nhật ký',
    changeLabel: 'Nhìn thấy thay đổi nhỏ',
    habitLabel: 'Thói quen phù hợp',
    habit: 'Ghi 2 dòng, hiểu mình hơn',
    resultLabel: 'Kết quả sàng lọc',
    levelLabel: 'Mức PHQ-9 hiện tại',
    level: 'Nhẹ',
    nextStepLabel: 'Bước tiếp theo',
    currentLevelLabel: 'Mức độ hiện tại',
    nextStep: 'Tiếp tục theo dõi cùng MentalBridge',
    values: [
      {
        title: 'Bạn viết, chúng tôi lắng nghe',
        text: 'Chỉ vài dòng nhật ký mỗi ngày, không cần "đúng chuẩn" hay hoàn hảo.',
      },
      {
        title: 'AI thấu hiểu điều chưa nói ra',
        text: 'Công nghệ xử lý ngôn ngữ nhận ra cảm xúc ẩn sau câu chữ của bạn.',
      },
      {
        title: 'Đúng người, đúng lúc',
        text: 'Khi cần, bạn được ghép nối với chuyên gia phù hợp mà không phải chờ đợi mơ hồ.',
      },
    ],
  },
  barriers: {
    eyebrow: 'Vì sao chúng tôi tồn tại',
    title: 'Rào cản lớn nhất không phải là bệnh, mà là bước đầu tiên.',
    intro:
      'Rất nhiều người mang theo lo âu, mất ngủ, mệt mỏi kéo dài nhưng chưa từng đi tìm hỗ trợ. Không phải vì họ không cần, mà vì con đường đến đó chưa từng rõ ràng.',
    mind: {
      tag: 'Tâm lý',
      title: 'Ngại thừa nhận',
      text: 'Nỗi sợ bị đánh giá khiến nhiều người giữ im lặng, ngay cả với người thân của mình.',
    },
    awareness: {
      tag: 'Nhận thức',
      title: 'Không gọi tên được cảm xúc',
      text: 'Mệt mỏi, lo âu, mất ngủ, nhưng không chắc đó là dấu hiệu của điều gì đang cần chú ý.',
    },
    access: {
      tag: 'Tiếp cận',
      title: 'Không biết bắt đầu từ đâu',
      text: 'Tìm ai, đặt lịch thế nào, mức độ của mình có "đủ nghiêm trọng" để tìm chuyên gia hay chưa.',
    },
  },
  journey: {
    companion: 'Mầm, người bạn đồng hành',
    eyebrow: 'Hành trình của bạn trên MentalBridge',
    title: '14 ngày cùng Mầm.',
    intro:
      'Khi bạn chưa biết mình đang bị sao và không còn sức tự tìm cách, Mầm đi cùng bạn từng bước: hiểu mình đang ở đâu, mỗi ngày một việc nhỏ, và gặp chuyên gia khi cần.',
    start: 'Bắt đầu 5 phút hiểu mình',
    steps: [
      {
        title: 'Hiểu mình trong 5 phút',
        text: 'Hai bài sàng lọc chuẩn PHQ-9 và GAD-7. Mầm giải thích kết quả bằng lời thường.',
      },
      {
        title: 'Chọn điều bạn muốn nhẹ đi',
        text: 'Giấc ngủ, áp lực học hay cô đơn. 14 ngày tới xoay quanh điều đó.',
      },
      {
        title: 'Mỗi ngày một việc nhỏ cùng Mầm',
        text: 'Mầm hỏi lại lời hẹn hôm qua, ở cạnh bạn ngày tệ, không trách khi bạn bỏ lỡ.',
      },
      {
        title: 'Ngày 14, thấy thay đổi của chính bạn',
        text: 'Nhìn lại cho thấy điều gì có vẻ giúp bạn. Cần thêm thì có chuyên gia thật.',
      },
    ],
  },
  features: {
    eyebrow: 'Bên trong MentalBridge',
    title: 'Mọi công cụ bạn cần, ở một nơi yên tĩnh.',
    listLabel: 'Các công cụ MentalBridge',
    journalImageAlt: 'Minh họa viết nhật ký cảm xúc',
    services: [
      {
        number: '01',
        title: 'Nhật ký cảm xúc',
        description:
          'Viết ra điều bạn đang trải qua mỗi ngày, riêng tư và không cần chỉnh sửa cho hoàn hảo.',
        note: 'Một khoảng riêng để lắng nghe chính mình',
      },
      {
        number: '02',
        title: 'Bài sàng lọc',
        description:
          'PHQ-9 và GAD-7 giúp bạn nhìn lại các dấu hiệu trầm cảm và lo âu trong 14 ngày gần đây.',
        note: 'Hiểu kết quả trước khi chọn bước tiếp theo',
      },
      {
        number: '03',
        title: 'Xem chuyên gia',
        description:
          'Tìm hiểu chuyên gia theo lĩnh vực bạn quan tâm và chủ động chọn người bạn muốn trao đổi.',
        note: 'Chọn dựa trên nhu cầu của chính bạn',
      },
      {
        number: '04',
        title: 'Trò chuyện trực tuyến',
        description:
          'Trao đổi trực tiếp với chuyên gia trong một không gian trò chuyện riêng tư.',
        note: 'Giữ cuộc trò chuyện tập trung và kín đáo',
      },
      {
        number: '05',
        title: 'Tài nguyên tự chăm sóc',
        description:
          'Bài tập thở, thiền và nội dung hướng dẫn nhẹ nhàng cho những ngày cần chậm lại.',
        note: 'Những thực hành nhỏ có thể dùng mỗi ngày',
      },
      {
        number: '06',
        title: 'Theo dõi tiến triển',
        description:
          'Biểu đồ cảm xúc và điểm số theo thời gian, để bạn thấy rõ hành trình của chính mình.',
        note: 'Nhìn thấy thay đổi theo cách không phán xét',
      },
    ],
    screening: {
      label: 'Minh họa hành trình từ trả lời PHQ-9 đến xem kết quả sàng lọc',
      title: 'Sàng lọc PHQ-9',
      subtitle: 'HIỂU TÍN HIỆU TRƯỚC KHI CHỌN BƯỚC TIẾP THEO',
      form: 'PHQ-9 · VI-VN',
      formNote: '9 câu hỏi bằng tiếng Việt',
      result: 'KẾT QUẢ',
      resultNote: 'Điểm và mức sàng lọc',
      clearResult: 'KẾT QUẢ RÕ RÀNG',
      clearResultNote: 'Điểm số dễ hiểu',
      understand: 'Hiểu tín hiệu',
      understandNote: 'để chọn bước tiếp theo',
      screening: 'Sàng lọc',
      notDiagnosis: 'Không chẩn đoán',
      review: 'Có thể xem lại',
    },
  },
  riskLevels: {
    eyebrow: 'Đọc kết quả đúng phạm vi',
    title: 'Ba điều cần biết sau khi hoàn thành PHQ-9.',
    score: {
      tag: 'Điểm số',
      title: 'Sàng lọc triệu chứng',
      text: 'Chín câu trả lời được cộng lại và đối chiếu với dải điểm của PHQ-9.',
      points: [
        'Khoảng điểm từ 0 đến 27',
        'Kết quả được xác nhận trước khi hiển thị',
      ],
    },
    safety: {
      tag: 'Mục an toàn',
      title: 'Độc lập với tổng điểm',
      text: 'Câu trả lời ở mục 9 được xem xét riêng và không tự thay đổi dải tổng điểm PHQ-9.',
      points: [
        'Không suy diễn ý định hoặc mức khẩn cấp',
        'Không tự động liên hệ bên thứ ba',
        'Cách đánh giá được lưu cùng kết quả',
      ],
    },
    limits: {
      tag: 'Giới hạn',
      title: 'Hiển thị trung thực',
      text: 'Tính năng hỗ trợ chưa sẵn sàng sẽ được ghi rõ là chưa khả dụng.',
      points: [
        'Không bịa khuyến nghị hoặc tài nguyên',
        'Không hứa ứng cứu hay giám sát 24/7',
        'Không khóa kết quả sau gói trả phí',
      ],
    },
  },
  cta: {
    title: 'Bước đầu tiên không cần phải lớn.',
    text: 'Chỉ cần vài phút cho một khảo sát ngắn. MentalBridge sẽ đồng hành cùng bạn từ đó.',
    start: 'Bắt đầu sàng lọc miễn phí',
  },
  footer: {
    tagline:
      'Cây cầu giúp bạn tiếp cận công cụ sàng lọc và tài nguyên hỗ trợ một cách nhẹ nhàng, kín đáo.',
    product: 'Sản phẩm',
    screening: 'Sàng lọc PHQ-9',
    journal: 'Nhật ký cảm xúc',
    specialists: 'Kết nối chuyên gia',
    selfCare: 'Tài nguyên tự chăm sóc',
    about: 'Về chúng tôi',
    story: 'Câu chuyện',
    team: 'Đội ngũ chuyên gia',
    security: 'Bảo mật & riêng tư',
    supportResources: 'Tài nguyên hỗ trợ',
    important: 'Thông tin quan trọng',
    scope: 'Phạm vi dịch vụ',
    privacy: 'Quyền riêng tư',
    contact: 'Liên hệ',
    disclaimer:
      '© 2026 MentalBridge. Đây là công cụ sàng lọc, không thay thế chẩn đoán y khoa.',
    status: 'Dự án đang phát triển, do Vũ Hữu Nguyên Khôi thực hiện.',
  },
  preloader: {
    label: 'A quiet breathing moment / Khoảnh khắc hít thở cùng MentalBridge',
    skip: 'Bỏ qua',
    first: {
      kicker: 'MỘT KHOẢNH KHẮC YÊN',
      label: 'THỞ CHẬM LẠI',
      inhale: 'Hít vào',
      exhale: 'Thở ra',
      question: 'Tìm lại khoảng bình yên.',
    },
    second: breathingCueEn,
  },
  crisis: {
    open: 'Mở hỗ trợ khẩn cấp',
    trigger: 'Cần hỗ trợ ngay',
    backdrop: 'Đóng khi chạm bên ngoài bảng hỗ trợ',
    panel: 'Bảng hỗ trợ khẩn cấp',
    eyebrow: 'Hỗ trợ ngay',
    title: 'Bạn không đơn độc',
    intro: 'Các số hỗ trợ dưới đây luôn hiện sẵn để bạn có thể gọi ngay.',
    close: 'Đóng bảng hỗ trợ khẩn cấp',
    contactsLabel: 'Số điện thoại hỗ trợ',
    contactNames: {
      'national-emergency': CRISIS_SUPPORT_CONTENT.contacts[0].name as string,
      'medical-emergency': CRISIS_SUPPORT_CONTENT.contacts[1].name as string,
    },
    call: 'Gọi',
    callLabel: 'Gọi {name} số {phone}',
    linksLabel: 'Các lựa chọn hỗ trợ khác',
    directory: 'Tìm cơ sở gần bạn',
    exercises: 'Bài tập ổn định cảm xúc',
    footer:
      'Không cần đăng nhập hay điền form để gọi hotline. Thông tin này luôn sẵn sàng, mọi lúc.',
  },
}

export type LandingCopy = typeof landingCopyVi
