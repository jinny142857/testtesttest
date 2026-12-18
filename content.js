/*
 * ============================================================================
 *  콘텐츠 모음 파일 (앞으로 학교명, 설명, 약속, 그림, 미션은 이 파일만 고치세요!)
 * ============================================================================
 *  [중요 안내]
 *  1. 그림·음성 경로는 맨 앞에 / 없이 상대 경로로 적어 주세요.
 *     예) "images/emblem.png", "images/comic_1_1.png", "audio/value_1.mp3"
 *  2. 생성형 AI로 만든 그림·만화·목소리는 isAiGenerated(또는 audioIsAiGenerated)를
 *     true로 바꾸면 바로 아래에 작은 회색 글씨로 '생성형 AI로 제작'이 자동 표시됩니다.
 *  3. 각 가치의 순서는 [만화 → 설명 → 미션 → 약속 → 배지]입니다.
 *     - 만화(comic.panels)가 모두 비어 있으면 자동으로 건너뛰고 설명부터 시작합니다.
 *     - 미션(mission.question과 choices)이 비어 있으면 자동으로 건너뛰고 약속으로 넘어갑니다.
 *     - 나중에 내용을 채워 넣기만 하면 해당 화면이 자동으로 순서대로 열립니다.
 *  4. 이름·서명·진행 상황은 어디에도 저장하거나 보내지 않습니다.
 * ============================================================================
 */

window.PLEDGE_CONTENT = {
  aiCreditText: "생성형 AI로 제작",
  badgeCreditText: "배지 그림: 생성형 AI로 제작",

  school: {
    name: "서울원광초등학교",
    emblem: {
      src: "images/emblem.png", // 맨 앞에 / 없이 상대 경로 (비워 두면 회색 자리에 이름만 표시)
      label: "교표",
      isAiGenerated: false,
    },
  },

  background: {
    src: "images/bg_keyring_workshop.jpg", // 맨 앞에 / 없이 상대 경로 (1장을 모든 화면에 재사용)
    isAiGenerated: true,
    creditText: "배경 그림: 생성형 AI로 제작",
  },

  app: {
    title: "AI·에듀테크 활용 약속",
    conceptName: "나만의 디벗 키링 공방",
    sourceNotice:
      "서울특별시교육청 「AI·에듀테크 공교육 도입 및 활용 가이드라인」을 바탕으로 만들었습니다.",
    startSummary:
      "5대 핵심 가치를 하나씩 살펴보고 약속을 체크해요. 키링 참 5개를 모두 뽑아 내 디벗 고리에 달면 나만의 약속 키링과 다짐서가 완성돼요.",
    startButton: "약속 시작하기",
    selectTitle: "가치 고르기",
    selectHint:
      "키링 공방의 5가지 핵심 가치 중 하나를 눌러 약속을 확인하고 키링 참을 달아 보세요.",
    selectDoneHint:
      "키링 참 5개를 모두 달아 약속 키링을 완성했어요! 다짐서 만들기를 눌러 완성해 보세요.",
    defaultAccent: "#62B8AD",
    certificateAccent: "#7798E6",
    dockTitle: "내 키링",
    privacyNotice: "입력한 이름과 서명은 어디에도 저장되거나 전송되지 않아요.",
  },

  certificate: {
    windowTitle: "나만의 디벗 키링 공방 · 완성 상장",
    title: "AI·에듀테크 활용 다짐서",
    pledgeStatement:
      "나는 5대 핵심 가치를 지키며 디벗과 AI·에듀테크를 바르고 안전하게 활용할 것을 다짐합니다.",
    signatureTitle: "약속 서명",
    stampLine1: "약속",
    stampLine2: "완료",
    downloadFilePrefix: "서울원광초등학교_AI에듀테크_다짐서",
  },

  values: [
    {
      id: "agency",
      order: 1,
      name: "주도성",
      color: "#38BFA8", // 맑은 민트 틸
      spot: { x: 24.6, y: 36.8 }, // 배경 그림 속 공방 자리 위치(%)
      badge: {
        src: "images/badge_agency.png",
        label: "주도성",
        isAiGenerated: true,
      },
      comic: {
        title: "4컷 만화",
        isAiGenerated: true, // 4컷 전체가 AI 제작이면 true로 변경
        creditText: "그림·목소리: 생성형 AI로 제작",
        durationMs: 5000,
        audioSrc: "",
        audioIsAiGenerated: true,
        panels: [
          {
            src: "images/comic_agency_1.png",
            alt: "하윤이가 교실 책상에서 태블릿으로 자료를 찾고 있는 모습",
            speaker: "하윤",
            text: "와, 태블릿으로 자료를 바로 찾았어!",
            audioSrc: "audio/comic_agency_1.mp3",
            audioDurationMs: 3768,
            audioIsAiGenerated: true,
            bubble: { x: 50, y: 2.4, align: "center", tail: "bottom", tailX: 52 },
            caption: "",
            isAiGenerated: true,
          },
          {
            src: "images/comic_agency_2.png",
            alt: "하윤이가 찾은 내용을 확인하지 않고 공책에 급하게 적으려는 모습",
            speaker: "하윤",
            text: "맞을 거야, 얼른 공책에 적어야지!",
            audioSrc: "audio/comic_agency_2.mp3",
            audioDurationMs: 2568,
            audioIsAiGenerated: true,
            bubble: { x: 50, y: 2.4, align: "center", tail: "bottom", tailX: 52 },
            caption: "",
            isAiGenerated: true,
          },
          {
            src: "images/comic_agency_3.png",
            alt: "하윤이가 연필을 멈추고 턱을 괸 채 찾은 정보가 맞는지 고민하는 모습",
            speaker: "하윤",
            text: "잠깐, 찾은 정보가 정말 맞을까?",
            audioSrc: "audio/comic_agency_3.mp3",
            audioDurationMs: 3456,
            audioIsAiGenerated: true,
            bubble: { x: 50, y: 2.4, align: "center", tail: "bottom", tailX: 52 },
            caption: "",
            isAiGenerated: true,
          },
          {
            src: "images/comic_agency_4.png",
            alt: "하윤이와 선생님이 함께 책을 펼쳐 태블릿과 비교하며 웃는 모습",
            speaker: "선생님",
            text: "책으로 다시 확인하다니 정말 멋져!",
            audioSrc: "audio/comic_agency_4.mp3",
            audioDurationMs: 3552,
            audioIsAiGenerated: true,
            bubble: { x: 2.6, y: 2.6, align: "left", maxWidth: 51, tail: "right", tailY: 50 },
            caption: "",
            isAiGenerated: true,
          },
        ],
      },
      explanation: {
        text: "도구는 도울 뿐, 스스로 생각하고 결정하는 힘이에요.",
        source: "", // 예: "근거: 5대 핵심 가치 · 주도성 · 15쪽"
        imageSrc: "",
        imageAlt: "",
        imageIsAiGenerated: false,
        audioSrc: "",
        audioIsAiGenerated: false,
      },
      mission: {
        type: "order", // 순서대로 누르기
        modeLabel: "순서대로 누르기",
        icon: "📋",
        tag: "미션",
        title: "꿀벌 조사 순서 정하기",
        screenTitle: "할 일 메모 · 꿀벌 조사",
        situation:
          "과학 시간, 디벗 '할 일 메모'에 꿀벌을 조사할 때 할 일이 뒤섞여 있어요.",
        instruction:
          "가장 먼저 해야 할 일부터 차례대로 하나씩 눌러 번호를 붙여요.",
        items: [
          {
            id: "search",
            emoji: "🔎",
            text: "디벗 백과에서 꿀벌 자료 찾아보기",
            order: 2,
          },
          {
            id: "think",
            emoji: "📝",
            text: "공책에 내 생각과 궁금한 점 적기",
            order: 1,
          },
          {
            id: "reflect",
            emoji: "🌟",
            text: "오늘 학습 기록을 읽으며 배운 점 점검하기",
            order: 4,
          },
          {
            id: "check",
            emoji: "📚",
            text: "교과서·선생님과 찾은 내용 맞춰 보기",
            order: 3,
          },
        ],
        hint: "기계를 켜기 전에는 내 생각부터 떠올리고, 자료를 찾은 뒤에는 맞는지 확인한 다음 마지막에 내 배움을 돌아봐요.",
        completeTitle: "미션 완료!",
        takeaway:
          "디벗을 쓰기 전에 스스로 먼저 생각하고, 찾은 정보는 책이나 선생님께 확인한 뒤 학습 기록까지 살펴보며 성장해요.",
        nextButtonText: "약속 보러 가기",
      },
      pledges: [
        { text: "AI·에듀테크를 쓰기 전에 스스로 먼저 생각하는 시간을 갖겠습니다.", source: "활용 전·40쪽" },
        { text: "찾은 정보가 맞는지 책이나 선생님께 다시 확인하겠습니다.", source: "활용 중·40쪽" },
        { text: "학습 기록을 살펴보며 내가 잘 성장하고 있는지 확인하겠습니다.", source: "활용 후·41쪽" },
      ],
    },
    {
      id: "purposefulness",
      order: 2,
      name: "합목적성",
      color: "#FF8533", // 탠저린 주황
      spot: { x: 50.0, y: 40.5 },
      badge: {
        src: "images/badge_purposefulness.png",
        label: "합목적성",
        isAiGenerated: true,
      },
      comic: {
        title: "4컷 만화",
        isAiGenerated: true,
        creditText: "그림·목소리: 생성형 AI로 제작",
        durationMs: 5000,
        audioSrc: "",
        audioIsAiGenerated: true,
        panels: [
          {
            src: "images/comic_purposefulness_1.png",
            alt: "하윤이가 교실 책상에서 디벗과 작은 새싹 화분을 보며 식물 관찰 공부를 시작하려는 모습",
            speaker: "하윤",
            text: "오늘은 디벗으로 식물 관찰 공부를 해야지!",
            audioSrc: "audio/comic_purposefulness_1.mp3",
            audioDurationMs: 3696,
            audioIsAiGenerated: true,
            bubble: { x: 50, y: 2.0, align: "center", tail: "bottom", tailX: 52 },
            caption: "",
            isAiGenerated: true,
          },
          {
            src: "images/comic_purposefulness_2.png",
            alt: "하윤이가 분홍빛으로 반짝이는 스티커 꾸미기 화면에 빠져 들떠 있는 모습",
            speaker: "하윤",
            text: "우와, 스티커 꾸미기 재밌다! 더 놀까?",
            audioSrc: "audio/comic_purposefulness_2.mp3",
            audioDurationMs: 3720,
            audioIsAiGenerated: true,
            bubble: { x: 50, y: 2.2, align: "center", tail: "bottom", tailX: 52 },
            caption: "",
            isAiGenerated: true,
          },
          {
            src: "images/comic_purposefulness_3.png",
            alt: "하윤이가 손을 멈추고 펼쳐진 공책과 새싹 화분을 바라보며 공부 목표를 떠올리는 모습",
            speaker: "하윤",
            text: "앗, 지금 할 일은 식물 관찰 공부잖아!",
            audioSrc: "audio/comic_purposefulness_3.mp3",
            audioDurationMs: 3768,
            audioIsAiGenerated: true,
            bubble: { x: 50, y: 2.2, align: "center", tail: "bottom", tailX: 52 },
            caption: "",
            isAiGenerated: true,
          },
          {
            src: "images/comic_purposefulness_4.png",
            alt: "하윤이가 차분하게 집중해 연필로 공책에 식물 관찰 내용을 정리하는 모습",
            speaker: "하윤",
            text: "공부 목표에 맞게 쓰니 훨씬 잘 정리돼!",
            audioSrc: "audio/comic_purposefulness_4.mp3",
            audioDurationMs: 3264,
            audioIsAiGenerated: true,
            bubble: { x: 50, y: 2.4, align: "center", tail: "bottom", tailX: 40 },
            caption: "",
            isAiGenerated: true,
          },
        ],
      },
      explanation: {
        text: "나의 배움과 성장에 도움이 될 때만 도구를 쓰는 거예요.",
        source: "",
        imageSrc: "",
        imageAlt: "",
        imageIsAiGenerated: false,
        audioSrc: "",
        audioIsAiGenerated: false,
      },
      mission: {
        type: "dismiss", // 오른쪽 ✕ 눌러 닫기
        modeLabel: "✕ 눌러 닫기",
        icon: "🔔",
        tag: "미션",
        title: "수업과 상관없는 알림 닫기",
        screenTitle: "알림 창 · 수학 시간",
        situation:
          "수학 시간, 디벗으로 분수 문제를 푸는데 알림 창에 알림 5개가 떴어요.",
        instruction:
          "지금 수학 공부와 상관없는 알림만 오른쪽 ✕를 눌러 닫아요.",
        items: [
          {
            id: "teacher",
            emoji: "👩‍🏫",
            text: '담임 선생님: "분수 3번까지 풀고 제출 버튼을 누르세요."',
            target: false,
          },
          {
            id: "avatar",
            emoji: "🎁",
            text: "학습 앱: 출석 완료! 지금 아바타 모자를 꾸며 보세요.",
            target: true,
          },
          {
            id: "worksheet",
            emoji: "📘",
            text: "수학 학습방: 분수 크기 비교 활동지가 도착했어요.",
            target: false,
          },
          {
            id: "art",
            emoji: "🎨",
            text: "미술 게시판: 어제 올린 내 그림에 하트가 5개 달렸어요.",
            target: true,
          },
          {
            id: "video",
            emoji: "📺",
            text: "영상 알림: 1분 만에 멀리 날아가는 종이비행기 접기",
            target: true,
          },
        ],
        hint: "학교나 학습 앱에서 온 알림이라도 '지금 수학 분수 공부'에 꼭 필요한 내용만 남기고 닫아 보세요.",
        completeTitle: "미션 완료!",
        takeaway:
          "디벗은 단순한 재미가 아니라 지금 수업의 학습 목표에 맞게 공부 목적으로만 사용해요.",
        nextButtonText: "약속 보러 가기",
      },
      pledges: [
        { text: "디벗과 AI·에듀테크를 수업을 위한 공부 목적으로만 사용하겠습니다.", source: "활용 전·40쪽" },
        { text: "단순한 재미가 아니라 해결하려던 학습 목표에 맞게 활용하겠습니다.", source: "활용 중·40쪽" },
        { text: "배움의 목적 없이 아무 때나 무분별하게 쓰지 않겠습니다.", source: "활용 후·41쪽" },
      ],
    },
    {
      id: "inclusivity",
      order: 3,
      name: "포용성",
      color: "#FF6B9E", // 버블검 핑크
      spot: { x: 75.4, y: 36.8 },
      badge: {
        src: "images/badge_inclusivity.png",
        label: "포용성",
        isAiGenerated: true,
      },
      comic: {
        title: "4컷 만화",
        isAiGenerated: true,
        creditText: "그림·목소리: 생성형 AI로 제작",
        durationMs: 5000,
        audioSrc: "",
        audioIsAiGenerated: true,
        panels: [
          {
            src: "images/comic_inclusivity_1.png",
            alt: "하윤이는 학습 화면을 열고 웃고 있고, 옆자리 민수는 자기 디벗을 보며 고민하는 모습",
            speaker: "하윤",
            text: "나는 학습 화면을 벌써 다 열었어!",
            audioSrc: "audio/comic_inclusivity_1.mp3",
            audioDurationMs: 3480,
            audioIsAiGenerated: true,
            bubble: { x: 50, y: 2.6, align: "center", tail: "bottom", tailX: 30 },
            caption: "",
            isAiGenerated: true,
          },
          {
            src: "images/comic_inclusivity_2.png",
            alt: "하윤이가 자기 디벗만 보고 혼자 먼저 끝내려 하고, 민수가 곤란해하며 곁눈질하는 모습",
            speaker: "하윤",
            text: "얼른 내 것부터 혼자 먼저 끝내야지!",
            audioSrc: "audio/comic_inclusivity_2.mp3",
            audioDurationMs: 2760,
            audioIsAiGenerated: true,
            bubble: { x: 50, y: 2.6, align: "center", tail: "bottom", tailX: 32 },
            caption: "",
            isAiGenerated: true,
          },
          {
            src: "images/comic_inclusivity_3.png",
            alt: "하윤이가 멈추고 고개를 돌려 어려워하는 민수를 따뜻한 표정으로 바라보는 모습",
            speaker: "하윤",
            text: "어, 민수가 어려워하네! 도와줘야겠다!",
            audioSrc: "audio/comic_inclusivity_3.mp3",
            audioDurationMs: 4128,
            audioIsAiGenerated: true,
            bubble: { x: 50, y: 2.6, align: "center", tail: "bottom", tailX: 34 },
            caption: "",
            isAiGenerated: true,
          },
          {
            src: "images/comic_inclusivity_4.png",
            alt: "하윤이가 민수의 디벗을 다정하게 가리키며 알려 주고, 민수가 활짝 웃는 모습",
            speaker: "민수",
            text: "고마워, 하윤아! 이제 나도 할 수 있어!",
            audioSrc: "audio/comic_inclusivity_4.mp3",
            audioDurationMs: 3216,
            audioIsAiGenerated: true,
            bubble: { x: 50, y: 2.6, align: "center", tail: "bottom", tailX: 84 },
            caption: "",
            isAiGenerated: true,
          },
        ],
      },
      explanation: {
        text: "누구도 소외되지 않고 친구 모두 함께 참여하고 배워요.",
        source: "",
        imageSrc: "",
        imageAlt: "",
        imageIsAiGenerated: false,
        audioSrc: "",
        audioIsAiGenerated: false,
      },
      mission: {
        type: "rephrase", // 말풍선 눌러 친절한 말로 바꾸기
        modeLabel: "친절한 말로 바꾸기",
        icon: "💬",
        tag: "미션",
        title: "모둠 채팅 말풍선 따뜻하게 바꾸기",
        screenTitle: "모둠 활동 채팅방",
        situation:
          '모둠 활동 중 민수가 채팅방에 "사진 올리는 버튼이 안 보여요."라고 적자 친구들의 말이 올라왔어요.',
        instruction:
          "친구를 속상하게 하거나 혼자만 하려는 말풍선을 눌러 친절한 말로 바꿔요.",
        items: [
          {
            id: "blame",
            emoji: "🐰",
            text: '"그것도 아직 못 찾아? 아까 선생님이 다 알려 줬잖아."',
            afterText: '"처음엔 헷갈릴 수 있어! 어느 화면인지 같이 볼까?"',
            target: true,
          },
          {
            id: "guide",
            emoji: "🐻",
            text: '"화면 위쪽 그림 모양 버튼을 누르면 사진이 올라가."',
            target: false,
          },
          {
            id: "solo",
            emoji: "🐥",
            text: '"민수는 그냥 가만히 있어. 시간 없으니까 내가 혼자 다 할게."',
            afterText: '"내가 방법 알려 줄게. 사진은 우리가 같이 넣어 보자!"',
            target: true,
          },
          {
            id: "wait",
            emoji: "🐶",
            text: '"잠깐 멈추고 민수 화면부터 같이 본 다음에 넘어가자."',
            target: false,
          },
          {
            id: "rush",
            emoji: "🐱",
            text: '"빨리 좀 해. 우리 모둠만 제일 늦어지면 안 되잖아."',
            afterText: '"천천히 해도 괜찮아! 하나씩 해결해서 함께 끝내자."',
            target: true,
          },
        ],
        hint: "겉으로는 빠르고 편해 보여도 친구를 재촉하거나 활동에서 빼는 말인지 다시 읽어 보세요.",
        completeTitle: "미션 완료!",
        takeaway:
          "나 혼자만 빨리 끝내지 않고, 디벗 쓰기를 어려워하는 친구를 따뜻하게 도우며 함께 배워요.",
        nextButtonText: "약속 보러 가기",
      },
      pledges: [
        { text: "선생님, 친구와 함께 협력하는 마음을 먼저 준비하겠습니다.", source: "활용 전·40쪽" },
        { text: "디벗과 AI·에듀테크 쓰기를 어려워하는 친구가 있으면 함께 돕겠습니다.", source: "활용 중·40쪽" },
        { text: "나 혼자만 잘하는 것이 아니라 친구들과 함께 성장하도록 노력하겠습니다.", source: "활용 후·41쪽" },
      ],
    },
    {
      id: "safety",
      order: 4,
      name: "안전성",
      color: "#FFD02B", // 레몬 옐로
      spot: { x: 28.4, y: 73.0 },
      badge: {
        src: "images/badge_safety.png",
        label: "안전성",
        isAiGenerated: true,
      },
      comic: {
        title: "4컷 만화",
        isAiGenerated: true,
        creditText: "그림·목소리: 생성형 AI로 제작",
        durationMs: 5000,
        audioSrc: "",
        audioIsAiGenerated: true,
        panels: [
          {
            src: "images/comic_safety_1.png",
            alt: "하윤이가 디벗 새 화면에 뜬 입력 칸을 호기심 어린 표정으로 바라보는 모습",
            speaker: "하윤",
            text: "새 화면에 내 정보를 적는 칸이 떴네!",
            audioSrc: "audio/comic_safety_1.mp3",
            audioDurationMs: 3960,
            audioIsAiGenerated: true,
            bubble: { x: 50, y: 2.4, align: "center", tail: "bottom", tailX: 52 },
            caption: "",
            isAiGenerated: true,
          },
          {
            src: "images/comic_safety_2.png",
            alt: "하윤이가 이름과 전화번호를 입력하려고 손가락을 화면 쪽으로 내미는 모습",
            speaker: "하윤",
            text: "이름이랑 전화번호를 얼른 적어 볼까?",
            audioSrc: "audio/comic_safety_2.mp3",
            audioDurationMs: 2952,
            audioIsAiGenerated: true,
            bubble: { x: 50, y: 2.4, align: "center", tail: "bottom", tailX: 52 },
            caption: "",
            isAiGenerated: true,
          },
          {
            src: "images/comic_safety_3.png",
            alt: "하윤이가 단호한 표정으로 두 손을 가슴 쪽으로 거두며 입력을 멈추는 모습",
            speaker: "하윤",
            text: "안 돼! 내 개인정보는 적으면 안 되지!",
            audioSrc: "audio/comic_safety_3.mp3",
            audioDurationMs: 3072,
            audioIsAiGenerated: true,
            bubble: { x: 50, y: 2.2, align: "center", tail: "bottom", tailX: 52 },
            caption: "",
            isAiGenerated: true,
          },
          {
            src: "images/comic_safety_4.png",
            alt: "하윤이가 손을 모으고 안심하며 웃고, 선생님이 옆에서 따뜻하게 칭찬하는 모습",
            speaker: "선생님",
            text: "개인정보를 안 적고 잘 멈췄어, 훌륭해!",
            audioSrc: "audio/comic_safety_4.mp3",
            audioDurationMs: 4032,
            audioIsAiGenerated: true,
            bubble: { x: 2.6, y: 2.6, align: "left", maxWidth: 51, tail: "right", tailY: 50 },
            caption: "",
            isAiGenerated: true,
          },
        ],
      },
      explanation: {
        text: "위험한 내용과 개인정보 유출로부터 나를 안전하게 지켜요.",
        source: "",
        imageSrc: "",
        imageAlt: "",
        imageIsAiGenerated: false,
        audioSrc: "",
        audioIsAiGenerated: false,
      },
      mission: {
        type: "mask", // 글 속 정보 조각 눌러 가리기
        modeLabel: "눌러서 가리기",
        icon: "🌐",
        tag: "미션",
        title: "글 올리기 전에 개인정보 가리기",
        screenTitle: "공개 질문 게시판 · 글쓰기",
        postTitle: "디벗 영상이 화면에 안 열려요",
        visibilityLabel: "전체 공개",
        situation:
          "디벗 영상이 안 열려 모두가 볼 수 있는 공개 질문 게시판에 올릴 글을 다 썼어요.",
        instruction:
          "글을 올리기 전에 남에게 보이면 안 되는 개인정보와 계정 정보만 눌러서 가려요.",
        items: [
          {
            id: "nick",
            before: "안녕하세요! ",
            emoji: "🐳",
            text: "별명: 파란고래",
            after: "예요. ",
            target: false,
          },
          {
            id: "unit",
            before: "",
            emoji: "📘",
            text: "과학 2단원 3번",
            after: " 영상이 화면에 안 열려요. ",
            target: false,
          },
          {
            id: "name",
            before: "",
            emoji: "👤",
            text: "이름: 김하윤",
            after: "이고, ",
            target: true,
            maskedText: "🔒 가려짐",
          },
          {
            id: "pw",
            before: "",
            emoji: "🔑",
            text: "비밀번호: sky1234",
            after: "로 들어갔어요. ",
            target: true,
            maskedText: "🔒 가려짐",
          },
          {
            id: "phone",
            before: "",
            emoji: "📱",
            text: "010-1234-5678",
            after: "로 답장해 주세요!",
            target: true,
            maskedText: "🔒 가려짐",
          },
        ],
        hint: "누구나 볼 수 있는 게시판이니 내가 누구인지 알 수 있는 정보와 내 계정에 들어갈 수 있는 정보만 가려 보세요.",
        completeTitle: "미션 완료!",
        takeaway:
          "이름·주소·전화번호 같은 개인정보와 계정 정보는 남에게 알리거나 입력하지 않고, 이상하거나 불편한 내용이 보이면 선생님이나 부모님께 바로 이야기해요.",
        nextButtonText: "약속 보러 가기",
      },
      pledges: [
        { text: "나의 개인정보(이름, 주소, 전화번호 등)와 계정 정보를 남에게 알리거나 입력하지 않겠습니다.", source: "활용 전·40쪽" },
        { text: "수업 중에 디벗으로 게임, 유튜브, SNS 등 수업과 관계없는 내용을 보지 않겠습니다.", source: "활용 중·40쪽" },
        { text: "불편하거나 이상한 내용을 보았을 때 선생님이나 부모님께 바로 이야기하겠습니다.", source: "활용 후·41쪽" },
      ],
    },
    {
      id: "transparency",
      order: 5,
      name: "투명성",
      color: "#5B8EFF", // 페리윙클 블루
      spot: { x: 71.6, y: 73.0 },
      badge: {
        src: "images/badge_transparency.png",
        label: "투명성",
        isAiGenerated: true,
      },
      comic: {
        title: "4컷 만화",
        isAiGenerated: true,
        creditText: "그림·목소리: 생성형 AI로 제작",
        durationMs: 5000,
        audioSrc: "",
        audioIsAiGenerated: true,
        panels: [
          {
            src: "images/comic_transparency_1.png",
            alt: "하윤이가 디벗에서 찾은 자료를 참고해 파란 고래 그림이 있는 발표지를 꾸미는 모습",
            speaker: "하윤",
            text: "디벗에서 찾은 자료로 발표지를 꾸미는 중!",
            audioSrc: "audio/comic_transparency_1.mp3",
            audioDurationMs: 3384,
            audioIsAiGenerated: true,
            bubble: { x: 50, y: 2.0, align: "center", tail: "bottom", tailX: 52 },
            caption: "",
            isAiGenerated: true,
          },
          {
            src: "images/comic_transparency_2.png",
            alt: "하윤이가 연필을 내려놓고 출처를 적지 않은 채 발표지를 끝내려는 모습",
            speaker: "하윤",
            text: "다 됐다! 어디서 찾았는지는 안 적을까?",
            audioSrc: "audio/comic_transparency_2.mp3",
            audioDurationMs: 2976,
            audioIsAiGenerated: true,
            bubble: { x: 50, y: 2.0, align: "center", tail: "bottom", tailX: 52 },
            caption: "",
            isAiGenerated: true,
          },
          {
            src: "images/comic_transparency_3.png",
            alt: "하윤이가 턱을 괴고 발표지 아래 빈칸을 보며 출처를 써야겠다고 깨닫는 모습",
            speaker: "하윤",
            text: "아니야, 가져온 자료의 출처는 꼭 써야지!",
            audioSrc: "audio/comic_transparency_3.mp3",
            audioDurationMs: 4080,
            audioIsAiGenerated: true,
            bubble: { x: 50, y: 2.2, align: "center", tail: "bottom", tailX: 52 },
            caption: "",
            isAiGenerated: true,
          },
          {
            src: "images/comic_transparency_4.png",
            alt: "하윤이가 발표지 아래쪽 출처 표시를 가리키며 웃고, 민수가 감탄하며 바라보는 모습",
            speaker: "민수",
            text: "출처까지 솔직하게 적었네! 믿음이 가!",
            audioSrc: "audio/comic_transparency_4.mp3",
            audioDurationMs: 3768,
            audioIsAiGenerated: true,
            bubble: { x: 2.4, y: 2.0, align: "left", maxWidth: 53, tail: "right", tailY: 50 },
            caption: "",
            isAiGenerated: true,
          },
        ],
      },
      explanation: {
        text: "어떻게 쓰고 도움을 받았는지 숨기지 않고 솔직히 알려요.",
        source: "",
        imageSrc: "",
        imageAlt: "",
        imageIsAiGenerated: false,
        audioSrc: "",
        audioIsAiGenerated: false,
      },
      mission: {
        type: "sticker", // 가져온 자료 눌러 출처 스티커 붙이기
        modeLabel: "출처 스티커 붙이기",
        icon: "🖥️",
        tag: "미션",
        title: "발표 자료에 출처 스티커 붙이기",
        screenTitle: "발표 자료 · 바다의 친구, 대왕고래",
        situation:
          "디벗으로 '바다의 친구, 대왕고래' 발표 자료 한 장을 막 완성했어요.",
        instruction:
          "내가 직접 만든 것이 아니라 다른 곳에서 가져온 자료만 눌러 '출처' 스티커를 붙여요.",
        items: [
          {
            id: "photo",
            emoji: "🖼️",
            text: "해양박물관 누리집에서 저장한 대왕고래 사진",
            target: true,
            stickerText: "🏷️ 출처: 해양박물관 누리집",
          },
          {
            id: "drawing",
            emoji: "🖍️",
            text: "디벗 그림판에 내가 직접 그린 고래 그림",
            target: false,
          },
          {
            id: "table",
            emoji: "📊",
            text: "어린이 백과사전에서 옮겨 적은 고래 크기 표",
            target: true,
            stickerText: "🏷️ 출처: 어린이 백과사전",
          },
          {
            id: "thought",
            emoji: "💭",
            text: '자료를 보고 쓴 나의 다짐: "바다 쓰레기를 줄여 고래를 지키고 싶어요."',
            target: false,
          },
          {
            id: "video",
            emoji: "🎬",
            text: '다큐 영상에서 듣고 받아 적은 설명: "대왕고래는 약 30미터까지 자란다."',
            target: true,
            stickerText: "🏷️ 출처: 교육 방송 영상",
          },
        ],
        hint: "디벗으로 만들었더라도 내가 직접 그린 그림·내 생각과, 누리집·백과사전·영상에서 가져온 자료를 나누어 살펴보세요.",
        completeTitle: "미션 완료!",
        takeaway:
          "어디까지 써도 되는지 선생님께 먼저 안내받고, 내가 스스로 만든 부분과 가져온 자료를 구분해 출처를 정직하게 밝혀요.",
        nextButtonText: "약속 보러 가기",
      },
      pledges: [
        { text: "선생님께 디벗과 AI·에듀테크를 어디까지 써도 되는지 먼저 안내받겠습니다.", source: "활용 전·40쪽" },
        { text: "결과물에 가져온 자료의 출처를 정직하게 밝히고 표시하겠습니다.", source: "활용 중·40쪽" },
        { text: "도움받아 가져온 부분과 내가 스스로 생각한 부분을 구분하여 밝히겠습니다.", source: "활용 후·41쪽" },
      ],
    },
  ],
};
