<div align="center">

<img src="mentalbridge/public/mam/mam-v03-idle.svg" alt="Mầm, the MentalBridge companion" width="140">

# MentalBridge Frontend

### Web and mobile clients for MentalBridge

*Hệ thống thông minh sàng lọc sớm và can thiệp sức khỏe tâm thần dựa trên AI*

[![Next.js 16](https://img.shields.io/badge/Next.js-16.3-2F5A53?style=flat-square&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![React 19](https://img.shields.io/badge/React-19.2-2F5A53?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![Expo SDK 57](https://img.shields.io/badge/Expo_SDK-57-2F5A53?style=flat-square&logo=expo&logoColor=white)](https://expo.dev/)
[![React Native](https://img.shields.io/badge/React_Native-0.86-2F5A53?style=flat-square&logo=react&logoColor=white)](https://reactnative.dev/)
[![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-D9A35B?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Playwright](https://img.shields.io/badge/Tested_with-Vitest_·_Playwright-D9A35B?style=flat-square&logo=playwright&logoColor=white)](https://playwright.dev/)
[![SEP490 Fall 2026](https://img.shields.io/badge/Capstone-SEP490_Fall_2026-5B7C99?style=flat-square)](#-capstone-project)

**[Apps](#-apps)** · **[What users can do](#-what-users-can-do)** · **[Getting started](#-getting-started)** · **[Documentation](#-documentation)** · **[Backend repo](https://github.com/NgyenKhoi/mentalbridge-backend)**

</div>

---

MentalBridge is a consent-based mental-health screening and early-support platform for Vietnamese students and young adults. This repository holds its two delivery clients. The backend services, API contracts and architecture decisions live in [mentalbridge-backend](https://github.com/NgyenKhoi/mentalbridge-backend).

> [!IMPORTANT]
> MentalBridge is a screening and early-support product. It does **not** provide a medical diagnosis, psychiatric evaluation, emergency service or treatment, and it does not replace professional care.

<div align="center">
  <img src="mentalbridge/docs/evidence/mb-775-mam-light-desktop-1440.png" alt="MentalBridge member home: today's next step from the support plan and the daily emotion check-in" width="860">
  <br>
  <sub>Member home on the web: the next step from the SupportPlan, the daily emotion check-in and Mầm.</sub>
</div>

## 📦 Apps

<table>
<tr>
<td width="50%" valign="top">

### 🖥️ [Web](mentalbridge/)

Next.js 16 App Router application with a **same-origin BFF** (`app/api`). Upstream service URLs and tokens stay on the server; the browser only talks to its own origin.

Next.js 16.3 · React 19.2 · Framer Motion · CSS Modules · TanStack Query · Axios

</td>
<td width="50%" valign="top">

### 📱 [Mobile](mobile/)

Expo / React Native app for **Android and iOS**, calling the backend REST APIs directly. Credentials live in `expo-secure-store`.

Expo SDK 57 · React Native 0.86 · Expo Router · TanStack Query · Zod

</td>
</tr>
</table>

## 🌱 What users can do

| | Member | Specialist | Administrator |
| --- | --- | --- | --- |
| 🩺 | PHQ-9 / GAD-7 screening on a calm river journey, results and history | Client continuity and consultation brief | Safety Directory and content |
| 🌿 | Support Guide and a quest-style SupportPlan | Availability and appointment decisions | Specialist verification |
| 📔 | Journal, daily emotion check-in, Look Back | Session summaries | Moderation and audit |
| 🤖 | Mầm AI companion by text and voice | — | — |
| 🧑‍⚕️ | Specialist discovery, booking, chat and video | Earnings and payouts | Appointments and disputes |
| 💬 | Peer community, anonymous posts, direct and group chat | — | Reports and payments |

**Mầm** is the companion who lives across the app: a small sprout that reacts to how you feel, guides first-time users and keeps you company during check-ins.

## 🚀 Getting started

**Requirements:** Node.js 22 and the backend running locally or on staging (see the [backend README](https://github.com/NgyenKhoi/mentalbridge-backend#-getting-started)).

**Web**

```powershell
cd mentalbridge
npm ci
Copy-Item .env.example .env.local
npm run dev            # http://localhost:3000
```

**Mobile**

```powershell
cd mobile
npm ci
npx expo start         # needs an Expo development build on the device
```

**Quality checks (web)**

```powershell
npm run lint
npm run typecheck
npm test
```

## 📁 Repository layout

```text
mentalbridge-frontend/
├── mentalbridge/          Next.js web app
│   ├── app/               routes and the same-origin BFF (app/api)
│   ├── features/          feature modules (assessment, support-plan, journal, mam, …)
│   ├── components/ui/     shared visual primitives
│   ├── lib/               API clients, realtime, generated contracts
│   └── docs/              architecture and engineering decisions
├── mobile/                Expo / React Native app
└── scripts/               repository scripts
```

## 📚 Documentation

| Topic | Document |
| --- | --- |
| Web setup and runtime | [mentalbridge/README.md](mentalbridge/README.md) |
| Web architecture | [mentalbridge/docs/README.md](mentalbridge/docs/README.md) |
| Mobile runtime and builds | [mobile/README.md](mobile/README.md) |
| Contributing | [CONTRIBUTING.md](CONTRIBUTING.md) · [AGENTS.md](AGENTS.md) |

The HTML context-diagram files at the repository root and the design artifacts inside the application are references. The executable Next.js application is the source of truth for implemented UI behavior.

## 🎓 Capstone project

| | |
| --- | --- |
| Course | SEP490 Capstone Project, Software Engineering, Fall 2026 |
| Supervisor | Lê Thị Bích Tra |
| Team | Vũ Hữu Nguyên Khôi (leader) · Trần Hồ Thảo Nguyên · Phan Thị Ngọc Quyên · Nguyễn Hữu Hoàng Vũ · Nguyễn Phương Thảo |
| Project tracking | Jira project `MB` |

## 📄 License

See [LICENSE](LICENSE).

<div align="center">
<sub>Made with care by the MentalBridge team 🌱</sub>
</div>
