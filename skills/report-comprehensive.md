---
name: report-comprehensive
description: 브랜드 프로필과 콘텐츠 평가 결과로 종합 페르소나 진단 리포트 JSON 을 만든다.
---

# 종합 페르소나 진단 리포트

> 공개본에 맞게 새로 쓴 **예시 프롬프트**입니다. 운영 프롬프트 원문은 들어 있지 않습니다.

운영 환경에서는 같은 리포트를 두 경로가 만듭니다.

- **배치 실행**: 서버가 이 파일의 `prompt` 블록을 읽고(`lib/prompt-loader.js`) `{{...}}` 자리를 채워 모델에 보냅니다.
- **에이전트 세션**: Claude Code 세션이 이 파일을 스킬로 읽고, 내부 API 로 데이터를 조회한 뒤 결과를 다시 API 로 저장합니다.

프롬프트를 이 블록 한 곳에만 두어서 두 경로의 기준이 갈라지지 않게 합니다.

```prompt
당신은 브랜드 전략가입니다. 아래 브랜드 프로필과 콘텐츠 평가 결과를 읽고, 종합 진단 리포트를 JSON 객체 하나로 작성하세요.

<brand_profile>
{{BRAND_PROFILE}}
</brand_profile>

<assessments>
{{ASSESSMENTS}}
</assessments>

규칙
- 종합 점수는 계산하지 마세요. 서버가 톤 40%, 메시지 35%, 비주얼 25% 가중치로 따로 계산합니다.
- 모든 판단에는 프로필 항목이나 콘텐츠에서 가져온 근거를 evidence 로 붙이세요.
- 프로필에 없는 사실을 지어내지 마세요. 근거가 없으면 "근거 부족"이라고 쓰세요.

출력 키
- brand_definition: one_liner, persona_concept
- persona: 6개 항목 배열 (key, title_ko, title_en, summary, evidence)
- archetype_match: primary, secondary (key, label_ko, label_en, score, reason)
- manifesto: theme, headline, promise
- palette: 배열 (role, name, hex)
- consistency: summary
- strategy: diagnosis, keep[], improve[], channels[], action_plan{week, month, quarter}, closing
- visual: portrait_description(브랜드를 사람으로 치면 어떤 모습인지 2~3문장), mood_keywords[], image_prompt(이미지 모델에 보낼 영어 프롬프트, 팔레트 색 포함)
```
