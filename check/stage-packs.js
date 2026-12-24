// =====================================================================
// 착착체크 (Check) — 학년/단계 설정 팩 + 로컬 미리보기용 시드 데이터
// check/stage-packs.js
//
// · CHECK_PACKS  : stagePack 3종 (seed.sql 의 stage_packs.config_json 과 같은 내용)
//       ru_school_1_11      러시아 1~11학년 (1~4 / 5~9 / 10~11)
//       kr_school_1_12      한국 초1~고3
//       generic_level_v1_n  일반 레벨 Lv.1~10
// · CHECK_TAGS   : P·E·R·S·ON 모토 태그 (Patience · Esteem · Repeat · Slice · On-Line)
// · CHECK_TENANT_CHOICES : 상단 학원 전환 드롭다운 (ark / kr-demo / generic)
// · CHECK_MOCK   : /api/check/* 가 아직 배포되지 않았을 때 쓰는 오프라인 미리보기 데이터.
//                  seed.sql 과 같은 학원·학생·기록을 담는다. (화면에 "로컬 미리보기 모드" 표시)
//
// ※ 이 파일에는 실제 학생 개인정보나 비밀값이 없습니다. 모두 예시 데이터입니다.
// =====================================================================

(function () {
  'use strict';

  var CHECK_PACKS = {
  "ru_school_1_11": {
    "id": "ru_school_1_11",
    "version": 1,
    "name": {
      "ko": "러시아 학년제 (1~11학년)",
      "ru": "Российская школьная система (1–11 классы)"
    },
    "stage_label": {
      "ko": "학년",
      "ru": "Класс"
    },
    "default_lang": "ko",
    "groups": [
      {
        "id": "primary",
        "order": 1,
        "label": {
          "ko": "초등",
          "ru": "Начальная школа"
        },
        "color": "#3A7CA5"
      },
      {
        "id": "basic",
        "order": 2,
        "label": {
          "ko": "기본 중등",
          "ru": "Основная школа"
        },
        "color": "#1F6B52"
      },
      {
        "id": "secondary",
        "order": 3,
        "label": {
          "ko": "고등",
          "ru": "Средняя школа"
        },
        "color": "#8A5A9E"
      }
    ],
    "stages": [
      {
        "id": "g1",
        "order": 1,
        "group": "primary",
        "label": {
          "ko": "1학년",
          "ru": "1 класс"
        }
      },
      {
        "id": "g2",
        "order": 2,
        "group": "primary",
        "label": {
          "ko": "2학년",
          "ru": "2 класс"
        }
      },
      {
        "id": "g3",
        "order": 3,
        "group": "primary",
        "label": {
          "ko": "3학년",
          "ru": "3 класс"
        }
      },
      {
        "id": "g4",
        "order": 4,
        "group": "primary",
        "label": {
          "ko": "4학년",
          "ru": "4 класс"
        }
      },
      {
        "id": "g5",
        "order": 5,
        "group": "basic",
        "label": {
          "ko": "5학년",
          "ru": "5 класс"
        }
      },
      {
        "id": "g6",
        "order": 6,
        "group": "basic",
        "label": {
          "ko": "6학년",
          "ru": "6 класс"
        }
      },
      {
        "id": "g7",
        "order": 7,
        "group": "basic",
        "label": {
          "ko": "7학년",
          "ru": "7 класс"
        }
      },
      {
        "id": "g8",
        "order": 8,
        "group": "basic",
        "label": {
          "ko": "8학년",
          "ru": "8 класс"
        }
      },
      {
        "id": "g9",
        "order": 9,
        "group": "basic",
        "label": {
          "ko": "9학년",
          "ru": "9 класс"
        }
      },
      {
        "id": "g10",
        "order": 10,
        "group": "secondary",
        "label": {
          "ko": "10학년",
          "ru": "10 класс"
        }
      },
      {
        "id": "g11",
        "order": 11,
        "group": "secondary",
        "label": {
          "ko": "11학년",
          "ru": "11 класс"
        }
      }
    ],
    "domains": [
      {
        "id": "ru_language",
        "label": {
          "ko": "러시아어 의사소통",
          "ru": "Русский язык и речь"
        }
      },
      {
        "id": "literacy",
        "label": {
          "ko": "읽기·쓰기",
          "ru": "Чтение и письмо"
        }
      },
      {
        "id": "learning_habits",
        "label": {
          "ko": "학습 습관·과제",
          "ru": "Учебные привычки"
        }
      },
      {
        "id": "participation",
        "label": {
          "ko": "수업 참여·태도",
          "ru": "Участие и отношение"
        }
      },
      {
        "id": "social",
        "label": {
          "ko": "또래·정서",
          "ru": "Общение и эмоции"
        }
      }
    ],
    "rubric": [
      {
        "score": 1,
        "label": {
          "ko": "도움 필요",
          "ru": "Требуется помощь"
        }
      },
      {
        "score": 2,
        "label": {
          "ko": "성장 중",
          "ru": "Развивается"
        }
      },
      {
        "score": 3,
        "label": {
          "ko": "안정",
          "ru": "Уверенно"
        }
      },
      {
        "score": 4,
        "label": {
          "ko": "탁월",
          "ru": "Отлично"
        }
      }
    ],
    "report_cycles": [
      "weekly",
      "monthly"
    ],
    "record_prompt": {
      "ko": "오늘 수업에서 기억할 순간을 남겨 주세요.",
      "ru": "Запишите яркий момент сегодняшнего урока."
    }
  },
  "kr_school_1_12": {
    "id": "kr_school_1_12",
    "version": 1,
    "name": {
      "ko": "한국 학년제 (초1~고3)",
      "ru": "Корейская школьная система (1–12 классы)"
    },
    "stage_label": {
      "ko": "학년",
      "ru": "Класс"
    },
    "default_lang": "ko",
    "groups": [
      {
        "id": "elem",
        "order": 1,
        "label": {
          "ko": "초등",
          "ru": "Начальная школа"
        },
        "color": "#3A7CA5"
      },
      {
        "id": "mid",
        "order": 2,
        "label": {
          "ko": "중등",
          "ru": "Средняя школа"
        },
        "color": "#1F6B52"
      },
      {
        "id": "high",
        "order": 3,
        "label": {
          "ko": "고등",
          "ru": "Старшая школа"
        },
        "color": "#8A5A9E"
      }
    ],
    "stages": [
      {
        "id": "e1",
        "order": 1,
        "group": "elem",
        "label": {
          "ko": "초1",
          "ru": "1 класс"
        }
      },
      {
        "id": "e2",
        "order": 2,
        "group": "elem",
        "label": {
          "ko": "초2",
          "ru": "2 класс"
        }
      },
      {
        "id": "e3",
        "order": 3,
        "group": "elem",
        "label": {
          "ko": "초3",
          "ru": "3 класс"
        }
      },
      {
        "id": "e4",
        "order": 4,
        "group": "elem",
        "label": {
          "ko": "초4",
          "ru": "4 класс"
        }
      },
      {
        "id": "e5",
        "order": 5,
        "group": "elem",
        "label": {
          "ko": "초5",
          "ru": "5 класс"
        }
      },
      {
        "id": "e6",
        "order": 6,
        "group": "elem",
        "label": {
          "ko": "초6",
          "ru": "6 класс"
        }
      },
      {
        "id": "m7",
        "order": 7,
        "group": "mid",
        "label": {
          "ko": "중1",
          "ru": "7 класс"
        }
      },
      {
        "id": "m8",
        "order": 8,
        "group": "mid",
        "label": {
          "ko": "중2",
          "ru": "8 класс"
        }
      },
      {
        "id": "m9",
        "order": 9,
        "group": "mid",
        "label": {
          "ko": "중3",
          "ru": "9 класс"
        }
      },
      {
        "id": "h10",
        "order": 10,
        "group": "high",
        "label": {
          "ko": "고1",
          "ru": "10 класс"
        }
      },
      {
        "id": "h11",
        "order": 11,
        "group": "high",
        "label": {
          "ko": "고2",
          "ru": "11 класс"
        }
      },
      {
        "id": "h12",
        "order": 12,
        "group": "high",
        "label": {
          "ko": "고3",
          "ru": "12 класс"
        }
      }
    ],
    "domains": [
      {
        "id": "korean",
        "label": {
          "ko": "국어·독해",
          "ru": "Чтение и речь"
        }
      },
      {
        "id": "math",
        "label": {
          "ko": "수학·문제해결",
          "ru": "Математика"
        }
      },
      {
        "id": "habits",
        "label": {
          "ko": "학습 습관·과제",
          "ru": "Учебные привычки"
        }
      },
      {
        "id": "participation",
        "label": {
          "ko": "수업 참여·태도",
          "ru": "Участие и отношение"
        }
      },
      {
        "id": "social",
        "label": {
          "ko": "또래·정서",
          "ru": "Общение и эмоции"
        }
      }
    ],
    "rubric": [
      {
        "score": 1,
        "label": {
          "ko": "도움 필요",
          "ru": "Требуется помощь"
        }
      },
      {
        "score": 2,
        "label": {
          "ko": "성장 중",
          "ru": "Развивается"
        }
      },
      {
        "score": 3,
        "label": {
          "ko": "안정",
          "ru": "Уверенно"
        }
      },
      {
        "score": 4,
        "label": {
          "ko": "탁월",
          "ru": "Отлично"
        }
      }
    ],
    "report_cycles": [
      "weekly",
      "monthly"
    ],
    "record_prompt": {
      "ko": "오늘 수업에서 기억할 순간을 남겨 주세요.",
      "ru": "Запишите яркий момент сегодняшнего урока."
    }
  },
  "generic_level_v1_n": {
    "id": "generic_level_v1_n",
    "version": 1,
    "name": {
      "ko": "일반 레벨 (Lv.1~10)",
      "ru": "Общие уровни (1–10)"
    },
    "stage_label": {
      "ko": "레벨",
      "ru": "Уровень"
    },
    "default_lang": "ko",
    "groups": [
      {
        "id": "intro",
        "order": 1,
        "label": {
          "ko": "입문",
          "ru": "Начальный"
        },
        "color": "#3A7CA5"
      },
      {
        "id": "inter",
        "order": 2,
        "label": {
          "ko": "중급",
          "ru": "Средний"
        },
        "color": "#1F6B52"
      },
      {
        "id": "adv",
        "order": 3,
        "label": {
          "ko": "상급",
          "ru": "Продвинутый"
        },
        "color": "#8A5A9E"
      }
    ],
    "stages": [
      {
        "id": "lv1",
        "order": 1,
        "group": "intro",
        "label": {
          "ko": "Lv.1",
          "ru": "Ур. 1"
        }
      },
      {
        "id": "lv2",
        "order": 2,
        "group": "intro",
        "label": {
          "ko": "Lv.2",
          "ru": "Ур. 2"
        }
      },
      {
        "id": "lv3",
        "order": 3,
        "group": "intro",
        "label": {
          "ko": "Lv.3",
          "ru": "Ур. 3"
        }
      },
      {
        "id": "lv4",
        "order": 4,
        "group": "inter",
        "label": {
          "ko": "Lv.4",
          "ru": "Ур. 4"
        }
      },
      {
        "id": "lv5",
        "order": 5,
        "group": "inter",
        "label": {
          "ko": "Lv.5",
          "ru": "Ур. 5"
        }
      },
      {
        "id": "lv6",
        "order": 6,
        "group": "inter",
        "label": {
          "ko": "Lv.6",
          "ru": "Ур. 6"
        }
      },
      {
        "id": "lv7",
        "order": 7,
        "group": "inter",
        "label": {
          "ko": "Lv.7",
          "ru": "Ур. 7"
        }
      },
      {
        "id": "lv8",
        "order": 8,
        "group": "adv",
        "label": {
          "ko": "Lv.8",
          "ru": "Ур. 8"
        }
      },
      {
        "id": "lv9",
        "order": 9,
        "group": "adv",
        "label": {
          "ko": "Lv.9",
          "ru": "Ур. 9"
        }
      },
      {
        "id": "lv10",
        "order": 10,
        "group": "adv",
        "label": {
          "ko": "Lv.10",
          "ru": "Ур. 10"
        }
      }
    ],
    "domains": [
      {
        "id": "comprehension",
        "label": {
          "ko": "이해",
          "ru": "Понимание"
        }
      },
      {
        "id": "expression",
        "label": {
          "ko": "표현",
          "ru": "Выражение"
        }
      },
      {
        "id": "habits",
        "label": {
          "ko": "학습 습관",
          "ru": "Учебные привычки"
        }
      },
      {
        "id": "participation",
        "label": {
          "ko": "참여·태도",
          "ru": "Участие"
        }
      },
      {
        "id": "social",
        "label": {
          "ko": "협력·정서",
          "ru": "Взаимодействие"
        }
      }
    ],
    "rubric": [
      {
        "score": 1,
        "label": {
          "ko": "도움 필요",
          "ru": "Требуется помощь"
        }
      },
      {
        "score": 2,
        "label": {
          "ko": "성장 중",
          "ru": "Развивается"
        }
      },
      {
        "score": 3,
        "label": {
          "ko": "안정",
          "ru": "Уверенно"
        }
      },
      {
        "score": 4,
        "label": {
          "ko": "탁월",
          "ru": "Отлично"
        }
      }
    ],
    "report_cycles": [
      "weekly",
      "monthly"
    ],
    "record_prompt": {
      "ko": "오늘 수업에서 기억할 순간을 남겨 주세요.",
      "ru": "Запишите яркий момент сегодняшнего урока."
    }
  }
};

  var CHECK_TAGS = [
    { id: 'patience', letter: 'P', en: 'Patience',
      label: { ko: 'Patience · 인내', ru: 'Терпение' },
      sentence: { ko: '스스로 해낼 때까지 기다리며 끝까지 집중하는 힘(Patience)이 자라고 있습니다.',
                  ru: 'Растёт умение ждать и доводить дело до конца (Терпение).' } },
    { id: 'esteem', letter: 'E', en: 'Esteem',
      label: { ko: 'Esteem · 자존감', ru: 'Самоуважение' },
      sentence: { ko: '자신의 풀이를 믿고 당당하게 표현하는 태도(Esteem)가 돋보입니다.',
                  ru: 'Заметна уверенность в своих силах и чувство собственного достоинства (Самоуважение).' } },
    { id: 'repeat', letter: 'R', en: 'Repeat',
      label: { ko: 'Repeat · 반복', ru: 'Повторение' },
      sentence: { ko: '어려운 부분을 두 번, 세 번 반복해 익히는 습관(Repeat)이 몸에 배고 있습니다.',
                  ru: 'Закрепляется привычка повторять трудное несколько раз (Повторение).' } },
    { id: 'slice', letter: 'S', en: 'Slice',
      label: { ko: 'Slice · 나누기', ru: 'Ломтики' },
      sentence: { ko: '큰 과제를 작은 단계로 나누어 하나씩 해내는 힘(Slice)이 보입니다.',
                  ru: 'Умение делить большую задачу на маленькие шаги (Ломтики).' } },
    { id: 'online', letter: 'ON', en: 'On-Line',
      label: { ko: 'ON-Line · 온라인', ru: 'Онлайн' },
      sentence: { ko: '온라인 수업에서도 집중과 참여를 유지하고 있습니다(ON-Line).',
                  ru: 'Внимание и участие сохраняются и на онлайн-занятиях (Онлайн).' } }
  ];

  var CHECK_TENANT_CHOICES = [
    { code: 'ark', label: { ko: '사랑의 방주 (러시아 1~11)', ru: 'Ковчег любви (Россия 1–11)' } },
    { code: 'kr-demo', label: { ko: '한국형 기본 학원 (초1~고3)', ru: 'Корейский шаблон (1–12)' } },
    { code: 'generic', label: { ko: '일반 레벨 (Lv.1~10)', ru: 'Общие уровни (1–10)' } }
  ];

  // 로컬 미리보기(오프라인)용 시드 — seed.sql 과 같은 내용
  var CHECK_MOCK = {
  "tenants": {
    "ark": {
      "tenant": {
        "code": "ark",
        "name_ko": "사랑의 방주",
        "name_ru": "Ковчег любви",
        "domain": "ark.ejgjd.com",
        "stage_pack_id": "ru_school_1_11",
        "default_lang": "both",
        "brand": {
          "accent": "#E2C382",
          "logo": "",
          "footer_ko": "사랑의 방주 · ark.ejgjd.com",
          "footer_ru": "Ковчег любви · ark.ejgjd.com"
        }
      },
      "staff": [
        {
          "id": "usr_ark_dir",
          "display_name": "원장 (사랑의 방주)",
          "role": "director",
          "locale": "ko"
        },
        {
          "id": "usr_ark_irina",
          "display_name": "Ирина",
          "role": "teacher",
          "locale": "ru"
        },
        {
          "id": "usr_ark_olga",
          "display_name": "Ольга",
          "role": "teacher",
          "locale": "ru"
        },
        {
          "id": "usr_ark_natalia",
          "display_name": "Наталья",
          "role": "teacher",
          "locale": "ru"
        }
      ],
      "students": [
        {
          "id": "stu_ark_01",
          "student_code": "ark-s01",
          "display_name": "Алина",
          "stage_pack_id": "ru_school_1_11",
          "stage_id": "g3",
          "sd": "k7m2a9x4",
          "consent_photo": 1,
          "blur_required": 1,
          "status": "active"
        },
        {
          "id": "stu_ark_02",
          "student_code": "ark-s02",
          "display_name": "Максим",
          "stage_pack_id": "ru_school_1_11",
          "stage_id": "g6",
          "sd": "m4p9k2t7",
          "consent_photo": 0,
          "blur_required": 1,
          "status": "active"
        },
        {
          "id": "stu_ark_03",
          "student_code": "ark-s03",
          "display_name": "София",
          "stage_pack_id": "ru_school_1_11",
          "stage_id": "g10",
          "sd": "s2x6n8q3",
          "consent_photo": 1,
          "blur_required": 1,
          "status": "active"
        },
        {
          "id": "stu_ark_04",
          "student_code": "ark-s04",
          "display_name": "Даниил",
          "stage_pack_id": "ru_school_1_11",
          "stage_id": "g8",
          "sd": "d8q1r5w2",
          "consent_photo": 1,
          "blur_required": 1,
          "status": "active"
        },
        {
          "id": "stu_ark_05",
          "student_code": "ark-s05",
          "display_name": "Мила",
          "stage_pack_id": "ru_school_1_11",
          "stage_id": "g2",
          "sd": "l5v3b9h6",
          "consent_photo": 1,
          "blur_required": 1,
          "status": "active"
        },
        {
          "id": "stu_ark_06",
          "student_code": "ark-s06",
          "display_name": "Артём",
          "stage_pack_id": "ru_school_1_11",
          "stage_id": "g11",
          "sd": "a9t4c2j8",
          "consent_photo": 0,
          "blur_required": 1,
          "status": "active"
        }
      ],
      "records": [
        {
          "id": "rec_ark_01",
          "tenant_id": "tnt_ark",
          "student_id": "stu_ark_01",
          "author_id": "usr_ark_irina",
          "class_date": "2026-12-22",
          "kind": "photo",
          "note_ko": "오늘은 처음으로 짧은 이야기를 끝까지 소리 내어 읽었어요. 두 번 틀렸지만 스스로 다시 읽어 고쳤고, 마치고 나서 «Ещё раз!» 하며 한 번 더 읽었습니다.",
          "note_ru": "Сегодня Алина впервые дочитала короткий рассказ вслух до конца. Дважды ошиблась, но сама перечитала и исправила, а в конце попросила: «Ещё раз!»",
          "tags": [
            "patience",
            "esteem"
          ],
          "has_photo": 1,
          "blur_required": 1,
          "status": "pending",
          "review_note": null,
          "reviewed_by": null,
          "reviewed_at": null,
          "created_at": "2026-12-22 09:30:00"
        },
        {
          "id": "rec_ark_02",
          "tenant_id": "tnt_ark",
          "student_id": "stu_ark_02",
          "author_id": "usr_ark_olga",
          "class_date": "2026-12-23",
          "kind": "photo",
          "note_ko": "지난주에 어려워하던 격변화 연습을 오늘 두 번 반복했어요. 문제를 반으로 나누어 먼저 주격, 다음에 생격을 풀었고, 두 번째에는 혼자서 맞혔습니다.",
          "note_ru": "Упражнение на падежи, которое на прошлой неделе давалось трудно, Максим повторил дважды. Задачу разделили на две части: сначала именительный, затем родительный — со второго раза получилось самостоятельно.",
          "tags": [
            "repeat",
            "slice"
          ],
          "has_photo": 1,
          "blur_required": 1,
          "status": "pending",
          "review_note": null,
          "reviewed_by": null,
          "reviewed_at": null,
          "created_at": "2026-12-23 11:05:00"
        },
        {
          "id": "rec_ark_03",
          "tenant_id": "tnt_ark",
          "student_id": "stu_ark_03",
          "author_id": "usr_ark_olga",
          "class_date": "2026-12-23",
          "kind": "voice",
          "note_ko": "화상 수업에서 카메라를 켜고 참여했어요. 지난 시간 어휘 12개를 스스로 복습해 왔고, 모둠 활동에서 먼저 친구에게 질문하며 함께 문제를 풀었습니다.",
          "note_ru": "На онлайн-уроке София была с включённой камерой. Сама повторила 12 слов прошлого занятия, а в групповой работе первой задала вопрос подруге и помогла решить задание.",
          "tags": [
            "online",
            "repeat",
            "esteem"
          ],
          "has_photo": 0,
          "blur_required": 1,
          "status": "pending",
          "review_note": null,
          "reviewed_by": null,
          "reviewed_at": null,
          "created_at": "2026-12-23 14:20:00"
        },
        {
          "id": "rec_ark_04",
          "tenant_id": "tnt_ark",
          "student_id": "stu_ark_04",
          "author_id": "usr_ark_natalia",
          "class_date": "2026-12-18",
          "kind": "photo",
          "note_ko": "불규칙 동사 표를 작은 표로 나누어 외웠고, 수업 끝에 스스로 10문제를 풀어 8개를 맞혔습니다. 틀린 2개는 내일 다시 확인하기로 했어요.",
          "note_ru": "Неправильные глаголы Даниил учил по небольшим таблицам. В конце урока сам решил 10 заданий и верно выполнил 8. Два ошибочных разберёт завтра.",
          "tags": [
            "repeat",
            "slice"
          ],
          "has_photo": 1,
          "blur_required": 1,
          "status": "approved",
          "review_note": null,
          "reviewed_by": "usr_ark_dir",
          "reviewed_at": "2026-12-19 02:10:00",
          "created_at": "2026-12-18 12:40:00"
        },
        {
          "id": "rec_ark_05",
          "tenant_id": "tnt_ark",
          "student_id": "stu_ark_05",
          "author_id": "usr_ark_irina",
          "class_date": "2026-12-20",
          "kind": "photo",
          "note_ko": "차분히 끝까지 듣고, 손을 든 뒤 자신 있게 발표했어요. 발음이 어려운 단어를 세 번 천천히 따라 읽으며 스스로 고쳤습니다.",
          "note_ru": "Мила внимательно дослушала до конца, подняла руку и уверенно ответила. Трудные по произношению слова прочитала медленно трижды и сама исправилась.",
          "tags": [
            "patience",
            "esteem",
            "online"
          ],
          "has_photo": 1,
          "blur_required": 1,
          "status": "approved",
          "review_note": null,
          "reviewed_by": "usr_ark_dir",
          "reviewed_at": "2026-12-21 01:30:00",
          "created_at": "2026-12-20 10:15:00"
        },
        {
          "id": "rec_ark_06",
          "tenant_id": "tnt_ark",
          "student_id": "stu_ark_06",
          "author_id": "usr_ark_natalia",
          "class_date": "2026-12-19",
          "kind": "memo",
          "note_ko": "숙제로 출제한 독해 지문을 끝까지 풀어 왔어요. 모르는 단어는 문맥에서 뜻을 짐작해 표시해 두었습니다.",
          "note_ru": "Артём полностью выполнил домашний текст: незнакомые слова отметил и угадал их значение по контексту.",
          "tags": [
            "repeat",
            "online"
          ],
          "has_photo": 0,
          "blur_required": 1,
          "status": "held",
          "review_note": "구체적인 예시를 한 가지 더 넣어 주세요.",
          "reviewed_by": "usr_ark_dir",
          "reviewed_at": "2026-12-20 00:45:00",
          "created_at": "2026-12-19 13:00:00"
        },
        {
          "id": "rec_ark_07",
          "tenant_id": "tnt_ark",
          "student_id": "stu_ark_01",
          "author_id": "usr_ark_irina",
          "class_date": "2026-12-24",
          "kind": "memo",
          "note_ko": "어제 읽은 이야기의 새 단어 6개를 스스로 노트에 정리하고, 한 번씩 소리 내어 반복했습니다.",
          "note_ru": "Вчерашние 6 новых слов Алина сама выписала в тетрадь и повторила вслух по разу.",
          "tags": [
            "repeat"
          ],
          "has_photo": 0,
          "blur_required": 1,
          "status": "approved",
          "review_note": null,
          "reviewed_by": "usr_ark_dir",
          "reviewed_at": "2026-12-24 09:20:00",
          "created_at": "2026-12-24 08:40:00"
        },
        {
          "id": "rec_ark_08",
          "tenant_id": "tnt_ark",
          "student_id": "stu_ark_03",
          "author_id": "usr_ark_olga",
          "class_date": "2026-12-24",
          "kind": "memo",
          "note_ko": "긴 작문 과제를 서론·본론·결론으로 나누어 초안을 썼어요. 다음 수업에서 본론 예시를 두 가지 더 넣기로 했습니다.",
          "note_ru": "Длинное сочинение София разбила на вступление, основную часть и вывод и написала черновик. На следующем уроке добавит два примера.",
          "tags": [
            "slice",
            "esteem"
          ],
          "has_photo": 0,
          "blur_required": 1,
          "status": "pending",
          "review_note": null,
          "reviewed_by": null,
          "reviewed_at": null,
          "created_at": "2026-12-24 12:10:00"
        },
        {
          "id": "rec_ark_09",
          "tenant_id": "tnt_ark",
          "student_id": "stu_ark_02",
          "author_id": "usr_ark_olga",
          "class_date": "2026-12-24",
          "kind": "voice",
          "note_ko": "오늘 격변화를 세 번 반복한 뒤, 스스로 만든 문장 5개로 녹음 과제를 마쳤습니다.",
          "note_ru": "После трёх повторов падежей Максим записал голосовое задание из пяти собственных предложений.",
          "tags": [
            "repeat"
          ],
          "has_photo": 0,
          "blur_required": 1,
          "status": "pending",
          "review_note": null,
          "reviewed_by": null,
          "reviewed_at": null,
          "created_at": "2026-12-24 15:30:00"
        }
      ],
      "parent_links": {
        "demo-ark-s01": "stu_ark_01",
        "demo-ark-s02": "stu_ark_02",
        "demo-ark-s03": "stu_ark_03",
        "demo-ark-s04": "stu_ark_04",
        "demo-ark-s05": "stu_ark_05",
        "demo-ark-s06": "stu_ark_06"
      }
    },
    "kr-demo": {
      "tenant": {
        "code": "kr-demo",
        "name_ko": "한국형 기본 학원",
        "name_ru": "Базовый корейский шаблон",
        "domain": null,
        "stage_pack_id": "kr_school_1_12",
        "default_lang": "ko",
        "brand": {
          "accent": "#E2C382",
          "logo": "",
          "footer_ko": "한국형 기본 학원 템플릿",
          "footer_ru": "Базовый корейский шаблон"
        }
      },
      "staff": [
        {
          "id": "usr_kr_dir",
          "display_name": "원장 (한국형)",
          "role": "director",
          "locale": "ko"
        },
        {
          "id": "usr_kr_kim",
          "display_name": "김하은 선생님",
          "role": "teacher",
          "locale": "ko"
        },
        {
          "id": "usr_kr_park",
          "display_name": "박준호 선생님",
          "role": "teacher",
          "locale": "ko"
        }
      ],
      "students": [
        {
          "id": "stu_kr_01",
          "student_code": "kr-s01",
          "display_name": "김하늘",
          "stage_pack_id": "kr_school_1_12",
          "stage_id": "e3",
          "sd": "h3n2k9a4",
          "consent_photo": 1,
          "blur_required": 1,
          "status": "active"
        },
        {
          "id": "stu_kr_02",
          "student_code": "kr-s02",
          "display_name": "이도윤",
          "stage_pack_id": "kr_school_1_12",
          "stage_id": "e6",
          "sd": null,
          "consent_photo": 1,
          "blur_required": 1,
          "status": "active"
        },
        {
          "id": "stu_kr_03",
          "student_code": "kr-s03",
          "display_name": "박서연",
          "stage_pack_id": "kr_school_1_12",
          "stage_id": "m8",
          "sd": "s5y2n8e3",
          "consent_photo": 0,
          "blur_required": 1,
          "status": "active"
        },
        {
          "id": "stu_kr_04",
          "student_code": "kr-s04",
          "display_name": "최지우",
          "stage_pack_id": "kr_school_1_12",
          "stage_id": "h10",
          "sd": null,
          "consent_photo": 1,
          "blur_required": 1,
          "status": "active"
        }
      ],
      "records": [
        {
          "id": "rec_kr_01",
          "tenant_id": "tnt_kr",
          "student_id": "stu_kr_01",
          "author_id": "usr_kr_kim",
          "class_date": "2026-12-22",
          "kind": "photo",
          "note_ko": "오늘은 처음으로 짧은 이야기를 끝까지 소리 내어 읽었어요. 두 번 틀렸지만 스스로 다시 읽어 고쳤습니다.",
          "note_ru": "Сегодня Ким Ханыль впервые дочитала короткий рассказ вслух до конца и сама исправила две ошибки.",
          "tags": [
            "patience",
            "esteem"
          ],
          "has_photo": 1,
          "blur_required": 1,
          "status": "pending",
          "review_note": null,
          "reviewed_by": null,
          "reviewed_at": null,
          "created_at": "2026-12-22 09:50:00"
        },
        {
          "id": "rec_kr_02",
          "tenant_id": "tnt_kr",
          "student_id": "stu_kr_02",
          "author_id": "usr_kr_park",
          "class_date": "2026-12-23",
          "kind": "memo",
          "note_ko": "분수 계산 문제를 작은 단계로 나누어 풀었고, 틀린 문제를 두 번 반복해 다시 풀어 맞혔습니다.",
          "note_ru": "Задачи с дробями Доюн разделил на маленькие шаги и дважды повторил неверные задания — со второй попытки верно.",
          "tags": [
            "repeat",
            "slice"
          ],
          "has_photo": 0,
          "blur_required": 1,
          "status": "pending",
          "review_note": null,
          "reviewed_by": null,
          "reviewed_at": null,
          "created_at": "2026-12-23 13:10:00"
        },
        {
          "id": "rec_kr_03",
          "tenant_id": "tnt_kr",
          "student_id": "stu_kr_03",
          "author_id": "usr_kr_park",
          "class_date": "2026-12-21",
          "kind": "photo",
          "note_ko": "온라인 수업에서 카메라를 켜고 참여했고, 발표를 먼저 지원해 자신의 풀이를 설명했습니다.",
          "note_ru": "На онлайн-уроке Пак Соён была с камерой и первой вызвалась объяснить решение.",
          "tags": [
            "esteem",
            "online"
          ],
          "has_photo": 1,
          "blur_required": 1,
          "status": "pending",
          "review_note": null,
          "reviewed_by": null,
          "reviewed_at": null,
          "created_at": "2026-12-21 15:00:00"
        },
        {
          "id": "rec_kr_04",
          "tenant_id": "tnt_kr",
          "student_id": "stu_kr_04",
          "author_id": "usr_kr_kim",
          "class_date": "2026-12-19",
          "kind": "memo",
          "note_ko": "지난주 어휘 20개를 스스로 복습해 왔고, 수업 후 복습 과제를 제출했습니다.",
          "note_ru": "Чхве Джиу повторил 20 слов прошлой недели самостоятельно и сдал задание после урока.",
          "tags": [
            "repeat",
            "online"
          ],
          "has_photo": 0,
          "blur_required": 1,
          "status": "approved",
          "review_note": null,
          "reviewed_by": "usr_kr_dir",
          "reviewed_at": "2026-12-20 03:00:00",
          "created_at": "2026-12-19 12:20:00"
        },
        {
          "id": "rec_kr_05",
          "tenant_id": "tnt_kr",
          "student_id": "stu_kr_01",
          "author_id": "usr_kr_kim",
          "class_date": "2026-12-24",
          "kind": "memo",
          "note_ko": "어제 배운 새 단어 5개를 노트에 정리하고 소리 내어 두 번 반복했습니다.",
          "note_ru": "Пять новых слов Ким Ханыль выписала в тетрадь и дважды повторила вслух.",
          "tags": [
            "repeat"
          ],
          "has_photo": 0,
          "blur_required": 1,
          "status": "approved",
          "review_note": null,
          "reviewed_by": "usr_kr_dir",
          "reviewed_at": "2026-12-24 10:05:00",
          "created_at": "2026-12-24 09:30:00"
        },
        {
          "id": "rec_kr_06",
          "tenant_id": "tnt_kr",
          "student_id": "stu_kr_02",
          "author_id": "usr_kr_park",
          "class_date": "2026-12-24",
          "kind": "memo",
          "note_ko": "오늘 배운 분수 덧셈을 세 단계로 나누어 연습했습니다.",
          "note_ru": "Сегодня Доюн отработал сложение дробей в три шага.",
          "tags": [
            "slice"
          ],
          "has_photo": 0,
          "blur_required": 1,
          "status": "held",
          "review_note": "수업 날짜와 맞는지 한 번 더 확인해 주세요.",
          "reviewed_by": "usr_kr_dir",
          "reviewed_at": "2026-12-24 11:12:00",
          "created_at": "2026-12-24 10:40:00"
        }
      ],
      "parent_links": {
        "demo-kr-s01": "stu_kr_01",
        "demo-kr-s02": "stu_kr_02",
        "demo-kr-s03": "stu_kr_03",
        "demo-kr-s04": "stu_kr_04"
      }
    },
    "generic": {
      "tenant": {
        "code": "generic",
        "name_ko": "일반 레벨 데모",
        "name_ru": "Общий шаблон уровней",
        "domain": null,
        "stage_pack_id": "generic_level_v1_n",
        "default_lang": "ko",
        "brand": {
          "accent": "#E2C382",
          "logo": "",
          "footer_ko": "일반 레벨 템플릿",
          "footer_ru": "Общий шаблон уровней"
        }
      },
      "staff": [
        {
          "id": "usr_gen_dir",
          "display_name": "원장 (일반 레벨)",
          "role": "director",
          "locale": "ko"
        },
        {
          "id": "usr_gen_teacher",
          "display_name": "Teacher Han",
          "role": "teacher",
          "locale": "ko"
        }
      ],
      "students": [
        {
          "id": "stu_gen_01",
          "student_code": "gen-s01",
          "display_name": "Leo",
          "stage_pack_id": "generic_level_v1_n",
          "stage_id": "lv2",
          "sd": null,
          "consent_photo": 1,
          "blur_required": 1,
          "status": "active"
        },
        {
          "id": "stu_gen_02",
          "student_code": "gen-s02",
          "display_name": "Mia",
          "stage_pack_id": "generic_level_v1_n",
          "stage_id": "lv5",
          "sd": null,
          "consent_photo": 1,
          "blur_required": 1,
          "status": "active"
        },
        {
          "id": "stu_gen_03",
          "student_code": "gen-s03",
          "display_name": "Noah",
          "stage_pack_id": "generic_level_v1_n",
          "stage_id": "lv9",
          "sd": null,
          "consent_photo": 0,
          "blur_required": 1,
          "status": "active"
        }
      ],
      "records": [
        {
          "id": "rec_gen_01",
          "tenant_id": "tnt_gen",
          "student_id": "stu_gen_01",
          "author_id": "usr_gen_teacher",
          "class_date": "2026-12-22",
          "kind": "memo",
          "note_ko": "새 단원의 핵심 어휘 8개를 스스로 복습하고, 어려운 두 단어를 세 번 반복해 익혔습니다.",
          "note_ru": "Leo сам повторил 8 ключевых слов нового раздела и трижды отработал два трудных слова.",
          "tags": [
            "patience",
            "repeat"
          ],
          "has_photo": 0,
          "blur_required": 1,
          "status": "pending",
          "review_note": null,
          "reviewed_by": null,
          "reviewed_at": null,
          "created_at": "2026-12-22 11:00:00"
        },
        {
          "id": "rec_gen_02",
          "tenant_id": "tnt_gen",
          "student_id": "stu_gen_02",
          "author_id": "usr_gen_teacher",
          "class_date": "2026-12-23",
          "kind": "photo",
          "note_ko": "온라인 수업에서 먼저 손을 들고 자신의 답을 설명했습니다.",
          "note_ru": "На онлайн-занятии Mia первой подняла руку и объяснила свой ответ.",
          "tags": [
            "esteem",
            "online"
          ],
          "has_photo": 1,
          "blur_required": 1,
          "status": "approved",
          "review_note": null,
          "reviewed_by": "usr_gen_dir",
          "reviewed_at": "2026-12-23 13:00:00",
          "created_at": "2026-12-23 10:30:00"
        },
        {
          "id": "rec_gen_03",
          "tenant_id": "tnt_gen",
          "student_id": "stu_gen_03",
          "author_id": "usr_gen_teacher",
          "class_date": "2026-12-24",
          "kind": "photo",
          "note_ko": "긴 문제를 세 단계로 나누어 풀었고, 마지막 단계는 스스로 해냈습니다.",
          "note_ru": "Длинную задачу Ной разделил на три шага и последний шаг выполнил самостоятельно.",
          "tags": [
            "slice"
          ],
          "has_photo": 1,
          "blur_required": 1,
          "status": "pending",
          "review_note": null,
          "reviewed_by": null,
          "reviewed_at": null,
          "created_at": "2026-12-24 12:45:00"
        }
      ],
      "parent_links": {
        "demo-gen-s01": "stu_gen_01",
        "demo-gen-s02": "stu_gen_02",
        "demo-gen-s03": "stu_gen_03"
      }
    }
  }
};

  window.CHECK_PACKS = CHECK_PACKS;
  window.CHECK_TAGS = CHECK_TAGS;
  window.CHECK_TENANT_CHOICES = CHECK_TENANT_CHOICES;
  window.CHECK_MOCK = CHECK_MOCK;
})();
