'use client'

import React, { useState, useEffect, useMemo, useRef } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Shield,
  User,
  Calendar,
  ArrowRight,
  LifeBuoy,
  Moon,
  Zap,
  Heart,
  FileText,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react'

import { useFeedback } from '@/components/ui/FeedbackProvider'
import {
  getCareProfile,
  getCurrentConsents,
  saveCareProfile,
  getCurrentQuestionnaire,
  getPrivacyDisclosure,
  recordPrivacyDecision,
  submitInitialCheckAssessment,
  createInitialCheckEvaluation,
  getInitialCheckState,
} from '@/features/assessment/api/browser-care'
import { hasPendingAnonymousClaim } from '@/features/assessment/api/anonymous-claim'
import type { SupportTier } from '@/features/assessment/api/care-contract'
import { ReassessmentReview } from '@/features/assessment/components/ReassessmentReview'
import { getHomeNextStep } from '@/features/home/browser-home-next-step'
import { localToday } from '@/features/mam/companion-copy'
import { dispatchMamGuide } from '@/features/mam/mam-guide'
import { dispatchMamMoment } from '@/features/mam/mam-moments'
import { useMamPreferences } from '@/features/mam/mam-preferences'
import { useMamSuppress } from '@/features/mam/mam-suppression'
import { MamFocusPicker } from '@/features/mam/MamFocusPicker'
import {
  ensureCurrentSupportGuide,
  getGuidedJourney,
} from '@/features/support-guide/api/browser-support-guide'
import { useReactiveReducedMotion } from '@/lib/animations/use-reduced-motion'

import { isCalmMode } from './screening-river/river-mam-cues'
import { ScreeningRiverStage } from './screening-river/ScreeningRiverStage'
import { OptionLabel } from '@/features/assessment/components/OptionLabel'

import './onboarding-assessment.css'

export type OnboardingStep = 1 | 2 | 3 | 4

// ============================================================================
// QUESTIONNAIRE DEFINITIONS (PHQ-9 and GAD-7)
// ============================================================================
export const PHQ9_QUESTIONS = [
  {
    id: 'phq9_1',
    itemNumber: 1,
    prompt: 'Ít quan tâm hoặc niềm vui khi làm việc',
  },
  {
    id: 'phq9_2',
    itemNumber: 2,
    prompt: 'Cảm thấy chán nản, buồn rầu hoặc vô vọng',
  },
  {
    id: 'phq9_3',
    itemNumber: 3,
    prompt: 'Khó ngủ hoặc duy trì giấc ngủ, hoặc ngủ quá nhiều',
  },
  {
    id: 'phq9_4',
    itemNumber: 4,
    prompt: 'Cảm thấy mệt mỏi hoặc có ít năng lượng',
  },
  {
    id: 'phq9_5',
    itemNumber: 5,
    prompt: 'Kém ăn hoặc ăn quá nhiều',
  },
  {
    id: 'phq9_6',
    itemNumber: 6,
    prompt:
      'Cảm thấy tồi tệ về bản thân - hoặc rằng bạn là một kẻ thất bại hoặc đã khiến bản thân hoặc gia đình thất vọng',
  },
  {
    id: 'phq9_7',
    itemNumber: 7,
    prompt: 'Khó tập trung vào mọi thứ, chẳng hạn như đọc báo hoặc xem tivi',
  },
  {
    id: 'phq9_8',
    itemNumber: 8,
    prompt:
      'Di chuyển hoặc nói chậm đến mức người khác có thể nhận thấy? Hoặc ngược lại - bồn chồn hoặc bồn chồn đến mức bạn đã di chuyển xung quanh nhiều hơn bình thường',
  },
  {
    id: 'phq9_9',
    itemNumber: 9,
    prompt:
      'Suy nghĩ rằng tốt hơn hết là bạn nên chết hoặc làm tổn thương bản thân theo một cách nào đó',
    safetyItem: true,
  },
]

export const PHQ9_OPTIONS = [
  { value: 0, label: 'Không có gì' },
  { value: 1, label: 'Vài ngày' },
  { value: 2, label: 'Hơn nửa ngày' },
  { value: 3, label: 'Gần như mỗi ngày' },
]

type Questionnaire = Awaited<ReturnType<typeof getCurrentQuestionnaire>>

// Answers go to the server's current question ids, matched by item number. A missing item fails the
// send (the user keeps the answers and retries) instead of guessing ids the server would misfile.
function serverAnswers(
  questionnaire: Questionnaire,
  items: readonly { id: string; itemNumber: number }[],
  values: Record<string, number>,
) {
  return items.map((item) => {
    const questionId = questionnaire.questions.find(
      (question) => question.itemNumber === item.itemNumber,
    )?.questionId
    if (!questionId)
      throw new Error(`Questionnaire item ${item.itemNumber} is missing`)
    return { questionId, value: values[item.id] ?? 0 }
  })
}

export const GAD7_QUESTIONS = [
  {
    id: 'gad7_1',
    itemNumber: 1,
    prompt: 'Cảm giác hồi hộp, lo lắng hoặc cáu kỉnh',
  },
  {
    id: 'gad7_2',
    itemNumber: 2,
    prompt: 'Không thể dừng hoặc kiểm soát được việc lo lắng',
  },
  {
    id: 'gad7_3',
    itemNumber: 3,
    prompt: 'Lo lắng quá nhiều về những điều khác nhau',
  },
  {
    id: 'gad7_4',
    itemNumber: 4,
    prompt: 'Không thể thư giãn được',
  },
  {
    id: 'gad7_5',
    itemNumber: 5,
    prompt: 'Cảm thấy bồn chồn đến mức mà khó có thể ngồi yên một chỗ',
  },
  {
    id: 'gad7_6',
    itemNumber: 6,
    prompt: 'Trở nên dễ bực mình hoặc cáu kỉnh',
  },
  {
    id: 'gad7_7',
    itemNumber: 7,
    prompt: 'Cảm thấy sợ như thể có một điều gì đó khủng khiếp có thể xảy ra',
  },
]

export const GAD7_OPTIONS = [
  { value: 0, label: 'Không bao giờ' },
  { value: 1, label: 'Vài ngày' },
  { value: 2, label: 'Hơn một nửa số ngày' },
  { value: 3, label: 'Gần như hàng ngày' },
]

// The two parts of the screening as the step shows them; `first` is the part's first station on the river.
const SCREENING_PARTS = [
  {
    number: 1,
    phase: 'PHQ9',
    title: 'Tâm trạng',
    label: 'PHQ-9',
    count: PHQ9_QUESTIONS.length,
    first: 0,
  },
  {
    number: 2,
    phase: 'GAD7',
    title: 'Lo âu',
    label: 'GAD-7',
    count: GAD7_QUESTIONS.length,
    first: PHQ9_QUESTIONS.length,
  },
] as const

export default function OnboardingAssessmentJourney({
  accountId,
  purpose = 'INITIAL_CHECK',
  planReview = false,
}: {
  /** Lets the first result start the Mầm guide while Mầm's layout is not mounted. */
  accountId?: string
  purpose?: 'INITIAL_CHECK' | 'REASSESSMENT'
  planReview?: boolean
}) {
  const router = useRouter()
  const { showActionToast } = useFeedback()

  // Steps: 1 (Hồ sơ) -> 2 (Sàng lọc PHQ-9 & GAD-7) -> 3 (Ý nghĩa kết quả) -> 4 (Gợi ý hỗ trợ)
  const [currentStep, setCurrentStep] = useState<OnboardingStep>(
    purpose === 'REASSESSMENT' ? 2 : 1,
  )
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const isReassessment = purpose === 'REASSESSMENT'
  const [guideFailed, setGuideFailed] = useState(false)
  // Care's tier for the finished screening; null until it is known (or when the evaluation call failed).
  const [resultTier, setResultTier] = useState<SupportTier | null>(null)
  // "Để sau" on the focus picker; the picker lives on the first screening's result only.
  const [focusSkipped, setFocusSkipped] = useState(false)
  const continueRef = useRef<HTMLButtonElement>(null)
  // One idempotency key per questionnaire, so pressing again after a failed send cannot save it twice.
  const submissionKeys = useRef<Partial<Record<'PHQ9' | 'GAD7', string>>>({})
  const submissionKey = (code: 'PHQ9' | 'GAD7') =>
    (submissionKeys.current[code] ??= crypto.randomUUID())
  // Inline, next to the button: a toast would vanish while the user is still on the last question.
  const [submitFailed, setSubmitFailed] = useState(false)
  const showSubmitFailed = () => setSubmitFailed(true)
  const [showSafetyModal, setShowSafetyModal] = useState(false)
  // Safety never shares the screen with Mầm: the crisis panel, a SAFETY result, or one whose tier is unknown
  // hides her.
  // On step 2 the boat Mầm of the river scene is the only one, so the page dock Mầm hides.
  useMamSuppress(
    showSafetyModal ||
      currentStep === 2 ||
      (currentStep >= 3 &&
        (resultTier === null || resultTier === 'SAFETY_FOLLOW_UP_RECOMMENDED')),
    'hide',
  )
  // Step 4 of a reassessment: the primary action waits until Care says whether a plan is in use.
  const [hasPlan, setHasPlan] = useState(false)
  const [planState, setPlanState] = useState<'loading' | 'known' | 'failed'>(
    'loading',
  )
  const [planAttempt, setPlanAttempt] = useState(0)
  const [profileVersion, setProfileVersion] = useState<number | undefined>(
    undefined,
  )

  // Step 1: Profile form state
  const [displayName, setDisplayName] = useState('')
  const [birthYear, setBirthYear] = useState('')
  const [gender, setGender] = useState<'FEMALE' | 'MALE' | 'OTHER' | ''>('')
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({})

  // Step 2: Assessment state
  const [assessmentPhase, setAssessmentPhase] = useState<'PHQ9' | 'GAD7'>(
    'PHQ9',
  )
  const [questionIndex, setQuestionIndex] = useState(0)
  // Counts every pick or change of an option so the river Mầm can nod; it never carries the value.
  const [pickTick, setPickTick] = useState(0)
  const [phq9Answers, setPhq9Answers] = useState<Record<string, number>>({})
  const [gad7Answers, setGad7Answers] = useState<Record<string, number>>({})
  const [privacyPolicyVersion, setPrivacyPolicyVersion] =
    useState<'privacy-capstone-v3'>('privacy-capstone-v3')

  // Modals state
  const [showReviewModal, setShowReviewModal] = useState(false)
  const [reviewTab, setReviewTab] = useState<'PHQ9' | 'GAD7'>('PHQ9')

  // Resumed at GAD-7 after a reload: Care keeps the saved PHQ-9 (score and item-9 safety status), never the
  // answers, and nothing is stored in the browser.
  const [resumedPhq9, setResumedPhq9] = useState<{
    score: number
    item9Positive: boolean
  } | null>(null)
  // A claimed anonymous GAD-7 is already in Care's episode: PHQ-9 becomes the last questionnaire.
  const [resumedGad7, setResumedGad7] = useState<{ score: number } | null>(null)
  // Part change: PHQ-9 is saved and Mầm is crossing the bridge to GAD-7.
  const [crossing, setCrossing] = useState(false)
  const { motionOff } = useMamPreferences()
  const reducedMotion = useReactiveReducedMotion() || motionOff
  const focusQuestionRef = useRef(false)

  // Load profile & initial check status
  useEffect(() => {
    let active = true
    let redirecting = false
    async function init() {
      try {
        const [profileRes, disclosureRes, journeyRes, consentRes] =
          await Promise.allSettled([
            getCareProfile(),
            getPrivacyDisclosure(),
            isReassessment ? Promise.resolve(null) : getGuidedJourney(),
            isReassessment ? Promise.resolve(null) : getCurrentConsents(),
          ])

        if (!active) return

        // A retake after a completed initial check is a reassessment, so it closes the chặng and feeds plan review.
        const journey =
          journeyRes.status === 'fulfilled' ? journeyRes.value : null
        if (journey?.episodeId && !journey.assessmentInProgress) {
          redirecting = true
          router.replace('/initial-check?purpose=reassessment')
          return
        }

        if (profileRes.status === 'fulfilled' && profileRes.value) {
          const p = profileRes.value
          if (p.displayName) setDisplayName(p.displayName)
          if (p.dateOfBirth) {
            const year = p.dateOfBirth.split('-')[0]
            if (year) setBirthYear(year)
          }
          if (
            p.gender === 'MALE' ||
            p.gender === 'FEMALE' ||
            p.gender === 'OTHER'
          ) {
            setGender(p.gender)
          }
          setProfileVersion(p.version)
        }

        if (disclosureRes.status === 'fulfilled' && disclosureRes.value) {
          if (disclosureRes.value.version === 'privacy-capstone-v3') {
            setPrivacyPolicyVersion(disclosureRes.value.version)
          }
        }

        // A profile made on /profile, with screening consent for the current policy, skips step 1.
        const profile =
          profileRes.status === 'fulfilled' ? profileRes.value : null
        const policyVersion =
          disclosureRes.status === 'fulfilled'
            ? disclosureRes.value?.version
            : undefined
        const consented =
          consentRes.status === 'fulfilled' &&
          Boolean(
            consentRes.value?.decisions.some(
              (decision) =>
                decision.policyVersion === policyVersion && decision.granted,
            ),
          )
        const startsAtQuestions =
          isReassessment ||
          Boolean(profile?.displayName && profile.dateOfBirth && consented)
        if (!isReassessment && startsAtQuestions) setCurrentStep(2)

        // Care's screening episode decides where the questions resume: a saved PHQ-9 means GAD-7 item 1.
        if (startsAtQuestions) {
          const state = await getInitialCheckState(purpose).catch(() => null)
          if (!active) return
          if (state?.phase === 'GAD7') {
            setResumedPhq9({
              score: state.phq9.result.totalScore,
              item9Positive:
                state.phq9.result.safetyStatus === 'POSITIVE_SAFETY_SCREEN',
            })
            setAssessmentPhase('GAD7')
            setQuestionIndex(0)
          } else if (state?.phase === 'PHQ9' && state.gad7) {
            setResumedGad7({ score: state.gad7.result.totalScore })
          }
        }
      } catch {
        // Fallback to defaults
      } finally {
        if (active && !redirecting) setLoading(false)
      }
    }
    init()
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per mount; purpose comes from the URL
  }, [])

  // Handle Step 1 Save
  const handleSaveProfile = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    const errors: Record<string, string> = {}
    if (!displayName.trim()) {
      errors.displayName = 'Vui lòng nhập tên gọi hoặc biệt danh của bạn.'
    }
    const yearNum = parseInt(birthYear, 10)
    const currentYear = new Date().getFullYear()
    if (!birthYear.trim() || isNaN(yearNum) || yearNum < 1920) {
      errors.birthYear = 'Năm sinh không hợp lệ.'
    } else if (yearNum > currentYear - 18) {
      // Same 18+ rule as /profile (MINIMUM_AGE_NOT_MET); the year is saved as 1 January.
      errors.birthYear = 'Bạn cần đủ 18 tuổi để tạo hồ sơ.'
    }

    if (Object.keys(errors).length > 0) {
      setProfileErrors(errors)
      showActionToast({
        title: 'Vui lòng hoàn thiện các trường bắt buộc',
        tone: 'error',
      })
      return
    }

    setProfileErrors({})
    setSubmitting(true)
    try {
      const formattedDob = `${yearNum.toString().padStart(4, '0')}-01-01`
      await saveCareProfile(
        {
          displayName: displayName.trim(),
          dateOfBirth: formattedDob,
          gender: gender || null,
        },
        profileVersion,
      )

      await recordPrivacyDecision(true, privacyPolicyVersion).catch(
        () => undefined,
      )

      showActionToast({
        title: 'Đã lưu thông tin hồ sơ thành công',
        tone: 'success',
      })
      // The profile was the missing piece for saving an anonymous result the user asked to keep.
      if (hasPendingAnonymousClaim()) {
        router.replace('/assessment/anonymous/claim')
        return
      }
      setCurrentStep(2)
      setAssessmentPhase('PHQ9')
      setQuestionIndex(0)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch {
      showActionToast({
        title: 'Chưa lưu được hồ sơ. Hãy thử lại.',
        tone: 'error',
      })
    } finally {
      setSubmitting(false)
    }
  }

  // Answer handler for current question (allows free changing anytime)
  const handleSelectCurrentAnswer = (val: number) => {
    // Changed answers are a new submission: a key reused for a different payload would be rejected or replay the old one.
    delete submissionKeys.current[assessmentPhase]
    setSubmitFailed(false)
    setPickTick((tick) => tick + 1)
    if (assessmentPhase === 'PHQ9') {
      const q = PHQ9_QUESTIONS[questionIndex]
      if (q) {
        setPhq9Answers((prev) => ({ ...prev, [q.id]: val }))
      }
    } else {
      const q = GAD7_QUESTIONS[questionIndex]
      if (q) {
        setGad7Answers((prev) => ({ ...prev, [q.id]: val }))
      }
    }
  }

  // Navigation within Step 2
  const handlePreviousQuestion = () => {
    if (questionIndex > 0) {
      setQuestionIndex((prev) => prev - 1)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } else if (assessmentPhase === 'GAD7' && !resumedPhq9) {
      // Allow returning to PHQ-9 question 9 to review/change! After a reload only Care holds the PHQ-9.
      setAssessmentPhase('PHQ9')
      setQuestionIndex(PHQ9_QUESTIONS.length - 1)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  const handleNextQuestion = () => {
    const totalQ =
      assessmentPhase === 'PHQ9' ? PHQ9_QUESTIONS.length : GAD7_QUESTIONS.length
    if (questionIndex < totalQ - 1) {
      setQuestionIndex((prev) => prev + 1)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  // Complete PHQ-9 and advance to GAD-7
  const handleCompletePhq9AndStartGad7 = async () => {
    // Check if current question is answered
    const currentQ = PHQ9_QUESTIONS[questionIndex]
    if (currentQ && phq9Answers[currentQ.id] === undefined) {
      showActionToast({
        title: 'Vui lòng chọn đáp án trước khi tiếp tục',
        tone: 'warning',
      })
      return
    }

    setSubmitting(true)
    setSubmitFailed(false)
    try {
      // Save PHQ-9 in background
      const questionnaire = await getCurrentQuestionnaire('PHQ9')
      const submissionPayload = {
        questionnaireDefinitionId: questionnaire.definitionId,
        privacyPolicyVersion,
        privacyDisclosureAcknowledged: true as const,
        answers: serverAnswers(questionnaire, PHQ9_QUESTIONS, phq9Answers),
      }

      await submitInitialCheckAssessment(
        'PHQ9',
        submissionPayload,
        submissionKey('PHQ9'),
        purpose,
      )

      // The part-change panel says this while Mầm crosses; the toast speaks only when there is no panel.
      if (reducedMotion)
        showActionToast({
          title: 'Đã lưu bài PHQ-9. Tiếp tục làm bài GAD-7',
          tone: 'success',
        })
      // Halfway through: Mầm says so once a day (a story bubble, no buttons), but never after an answer to
      // item 9 (thoughts of self-harm): that screening goes on without a cheerful word.
      if ((phq9Answers.phq9_9 ?? 0) === 0)
        dispatchMamMoment({
          kind: 'screening-half',
          key: `screening-half:${localToday()}`,
        })
      setAssessmentPhase('GAD7')
      setQuestionIndex(0)
      // The part-change panel shows while Mầm crosses the bridge; under reduced motion GAD-7 opens at once.
      setCrossing(!reducedMotion)
      focusQuestionRef.current = true
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch {
      showSubmitFailed()
    } finally {
      setSubmitting(false)
    }
  }

  // Submit all assessments (GAD-7 done) and advance to Step 3
  const handleSubmitAllAssessments = async () => {
    // Usually GAD-7; PHQ-9 when a claimed GAD-7 is already saved in the episode.
    const code = assessmentPhase
    const questions = code === 'PHQ9' ? PHQ9_QUESTIONS : GAD7_QUESTIONS
    const answers = code === 'PHQ9' ? phq9Answers : gad7Answers
    const currentQ = questions[questionIndex]
    if (currentQ && answers[currentQ.id] === undefined) {
      showActionToast({
        title: 'Vui lòng chọn đáp án trước khi nộp bài',
        tone: 'warning',
      })
      return
    }

    setSubmitting(true)
    setSubmitFailed(false)
    try {
      const questionnaire = await getCurrentQuestionnaire(code)
      const submissionPayload = {
        questionnaireDefinitionId: questionnaire.definitionId,
        privacyPolicyVersion,
        privacyDisclosureAcknowledged: true as const,
        answers: serverAnswers(questionnaire, questions, answers),
      }

      try {
        await submitInitialCheckAssessment(
          code,
          submissionPayload,
          submissionKey(code),
          purpose,
        )
      } catch {
        showSubmitFailed()
        return
      }

      // Ensure evaluation baseline
      const evaluation = await createInitialCheckEvaluation(purpose).catch(
        () => undefined,
      )
      setResultTier(evaluation?.supportTier ?? null)
      // A first screening starts the Mầm guide (mam-guide design §5); it now plays on this result step
      // (the self-guided tier only). The professional tier has no guide: Mầm points to the specialist.
      if (purpose === 'INITIAL_CHECK' && evaluation) {
        dispatchMamGuide(
          { type: 'result', tier: evaluation.supportTier },
          accountId,
        )
        if (evaluation.supportTier === 'PROFESSIONAL_SUPPORT_RECOMMENDED')
          dispatchMamMoment({
            kind: 'result-professional',
            key: `result-professional:${localToday()}`,
          })
      }

      showActionToast({
        title: 'Đã hoàn thành hai bài sàng lọc PHQ-9 & GAD-7',
        tone: 'success',
      })
      setCurrentStep(3)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch {
      setCurrentStep(3)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } finally {
      setSubmitting(false)
    }
  }

  // Calculate scores for Step 3
  const phq9Score = useMemo(() => {
    return (
      resumedPhq9?.score ??
      Object.values(phq9Answers).reduce((acc, curr) => acc + curr, 0)
    )
  }, [phq9Answers, resumedPhq9])

  const gad7Score = useMemo(() => {
    return (
      resumedGad7?.score ??
      Object.values(gad7Answers).reduce((acc, curr) => acc + curr, 0)
    )
  }, [gad7Answers, resumedGad7])

  // Stations that have any answer (the river never shows which value).
  const answeredStations = useMemo(
    () => [
      ...PHQ9_QUESTIONS.flatMap((q, i) =>
        resumedPhq9 || q.id in phq9Answers ? [i] : [],
      ),
      ...GAD7_QUESTIONS.flatMap((q, i) =>
        resumedGad7 || q.id in gad7Answers ? [PHQ9_QUESTIONS.length + i] : [],
      ),
    ],
    [phq9Answers, gad7Answers, resumedPhq9, resumedGad7],
  )

  // Leaving with answers that are not saved yet asks first; a saved questionnaire or a send in flight does not.
  const hasUnsavedAnswers =
    currentStep === 2 &&
    !submitting &&
    Object.keys(assessmentPhase === 'PHQ9' ? phq9Answers : gad7Answers).length >
      0
  useEffect(() => {
    if (!hasUnsavedAnswers) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [hasUnsavedAnswers])

  // The panel never outlasts the crossing: if the map cannot report (hidden tab, no animation frames), GAD-7 opens anyway.
  useEffect(() => {
    if (!crossing) return
    const timer = window.setTimeout(() => setCrossing(false), 12000)
    return () => window.clearTimeout(timer)
  }, [crossing])

  const phq9LevelInfo = useMemo(() => {
    if (phq9Score <= 4) {
      return {
        levelLabel: 'Tối thiểu',
        range: 'Tối thiểu (0–4)',
        activeSegment: 0,
        color: '#2e7d32',
        summary:
          'Trong 14 ngày qua, các câu trả lời cho thấy ít hoặc không có biểu hiện trầm cảm, sức khỏe tâm lý ổn định.',
      }
    }
    if (phq9Score <= 9) {
      return {
        levelLabel: 'Nhẹ',
        range: 'Nhẹ (5–9)',
        activeSegment: 1,
        color: '#1e5646',
        summary:
          'Xuất hiện một số biểu hiện nhẹ liên quan đến tâm trạng hoặc năng lượng, cần quan tâm chăm sóc bản thân.',
      }
    }
    if (phq9Score <= 14) {
      return {
        levelLabel: 'Trung bình',
        range: 'Trung bình (10–14)',
        activeSegment: 2,
        color: '#e65100',
        summary:
          'Các triệu chứng mệt mỏi hoặc giảm hứng thú ở mức trung bình, có thể ảnh hưởng đến giấc ngủ và công việc.',
      }
    }
    if (phq9Score <= 19) {
      return {
        levelLabel: 'Khá nặng',
        range: 'Khá nặng (15–19)',
        activeSegment: 3,
        color: '#d84315',
        summary:
          'Biểu hiện tâm lý gặp khó khăn rõ rệt, cần các giải pháp can thiệp hành vi và hỗ trợ tích cực.',
      }
    }
    return {
      levelLabel: 'Nặng',
      range: 'Nặng (20–27)',
      activeSegment: 3,
      color: '#c62828',
      summary:
        'Biểu hiện mức độ nghiêm trọng, cần tham khảo ý kiến chuyên gia tâm lý hoặc bác sĩ chuyên khoa.',
    }
  }, [phq9Score])

  const gad7LevelInfo = useMemo(() => {
    if (gad7Score <= 4) {
      return {
        levelLabel: 'Tối thiểu',
        range: 'Tối thiểu (0–4)',
        activeSegment: 0,
        color: '#2e7d32',
        summary:
          'Trạng thái lo âu và căng thẳng ở mức rất thấp, cơ thể duy trì trạng thái thư giãn tốt.',
      }
    }
    if (gad7Score <= 9) {
      return {
        levelLabel: 'Nhẹ',
        range: 'Nhẹ (5–9)',
        activeSegment: 1,
        color: '#1e5646',
        summary:
          'Có dấu hiệu căng thẳng hoặc lo lắng nhẹ trong một số tình huống sinh hoạt thường nhật.',
      }
    }
    if (gad7Score <= 14) {
      return {
        levelLabel: 'Vừa',
        range: 'Vừa (10–14)',
        activeSegment: 2,
        color: '#e65100',
        summary:
          'Mức độ lo âu vừa phải, có thể gây bồn chồn, căng cơ hoặc khó tập trung vào công việc.',
      }
    }
    return {
      levelLabel: 'Nặng',
      range: 'Nặng (15–21)',
      activeSegment: 3,
      color: '#c62828',
      summary:
        'Mức độ lo âu cao thường trực, hệ thần kinh giao cảm bị kích thích liên tục gây kiệt sức.',
    }
  }, [gad7Score])

  // Retake assessment handler
  const handleRetakeAssessment = () => {
    setPhq9Answers({})
    setGad7Answers({})
    setResumedPhq9(null)
    setResumedGad7(null)
    setAssessmentPhase('PHQ9')
    setQuestionIndex(0)
    setCurrentStep(2)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // INITIAL_CHECK opens the Support Guide of the finished screening episode (the create call is
  // idempotent per episode). A reassessment also prepares its Guide (the Guide follows the latest
  // screening) and waits for it, but at most 6 s so the move to the review step never hangs; it
  // never touches the plan: the user reviews the last 14 days and decides about the plan afterwards.
  const handleContinue = async () => {
    if (isReassessment) {
      setSubmitting(true)
      try {
        await Promise.race([
          ensureCurrentSupportGuide(),
          new Promise((resolve) => window.setTimeout(resolve, 6000)),
        ])
      } catch {
        // The review does not need the Guide; History retries it for the latest screening.
      } finally {
        setSubmitting(false)
      }
      setCurrentStep(4)
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    setGuideFailed(false)
    setSubmitting(true)
    try {
      const guide = await ensureCurrentSupportGuide()
      router.push(`/support-guides/${encodeURIComponent(guide.supportGuideId)}`)
    } catch {
      setGuideFailed(true)
      setSubmitting(false)
    }
  }

  useEffect(() => {
    if (currentStep !== 4 || !isReassessment || planReview) return
    let active = true
    getHomeNextStep()
      .then((home) => {
        if (!active) return
        setHasPlan(home.plan != null)
        setPlanState('known')
      })
      .catch(() => active && setPlanState('failed'))
    return () => {
      active = false
    }
  }, [currentStep, isReassessment, planReview, planAttempt])

  const userInitial = displayName.trim()
    ? displayName.trim().charAt(0).toUpperCase()
    : 'K'

  if (loading) {
    return (
      <div className="onboarding-journey-container">
        <header className="oj-header">
          <div className="oj-brand">
            <span className="oj-brand-title">MentalBridge</span>
          </div>
        </header>
        <main
          className="oj-main"
          style={{ display: 'grid', placeItems: 'center', minHeight: '60vh' }}
        >
          <div style={{ textAlign: 'center' }}>
            <span
              aria-hidden="true"
              style={{
                display: 'inline-block',
                width: 36,
                height: 36,
                border: '3px solid #e2ede7',
                borderTopColor: '#1e5646',
                borderRadius: '50%',
                animation: 'spin 1s linear infinite',
              }}
            />
            <h2
              style={{
                marginTop: 16,
                color: '#16332a',
                fontSize: 18,
                fontFamily: 'var(--font-fraunces-variable), serif',
              }}
            >
              Đang tải bài sàng lọc…
            </h2>
          </div>
        </main>
      </div>
    )
  }

  // Current active questions and options in Step 2
  const activeQuestions =
    assessmentPhase === 'PHQ9' ? PHQ9_QUESTIONS : GAD7_QUESTIONS
  const activeOptions = assessmentPhase === 'PHQ9' ? PHQ9_OPTIONS : GAD7_OPTIONS
  const activeAnswers = assessmentPhase === 'PHQ9' ? phq9Answers : gad7Answers
  const activeQuestion = activeQuestions[questionIndex]
  const activeAnswer = activeQuestion
    ? activeAnswers[activeQuestion.id]
    : undefined
  const isLastQuestionOfCurrent = questionIndex === activeQuestions.length - 1
  const activePart = SCREENING_PARTS[assessmentPhase === 'PHQ9' ? 0 : 1]
  const stepIndex =
    assessmentPhase === 'PHQ9'
      ? questionIndex
      : PHQ9_QUESTIONS.length + questionIndex
  // Resumed after a reload: item 9 is known only through Care's safety status.
  const calmFromCare = resumedPhq9?.item9Positive === true

  return (
    <div className="onboarding-journey-container">
      {/* Top Header */}
      <header className="oj-header">
        <Link
          href="/dashboard"
          className="oj-brand"
          aria-label="MentalBridge Home"
        >
          <svg
            className="oj-logo-icon"
            viewBox="0 0 36 36"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <circle
              cx="18"
              cy="18"
              r="17"
              stroke="#1E5646"
              strokeWidth="2"
              fill="#F4F8F6"
            />
            <path
              d="M18 9C13.0294 9 9 13.0294 9 18C9 22.9706 13.0294 27 18 27C22.9706 27 27 22.9706 27 18"
              stroke="#1E5646"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M18 13C15.2386 13 13 15.2386 13 18C13 20.7614 15.2386 23 18 23"
              stroke="#2E7D32"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <circle cx="18" cy="18" r="2.5" fill="#1E5646" />
          </svg>
          <div className="oj-brand-text">
            <span className="oj-brand-title">MentalBridge</span>
            <span className="oj-brand-sub">KHÔNG GIAN SÀNG LỌC</span>
          </div>
        </Link>

        {/* Stepper Progress */}
        <nav className="oj-stepper" aria-label="Tiến trình đồng hành">
          <div
            className={`oj-step-item ${currentStep === 1 ? 'active' : ''} ${currentStep > 1 ? 'completed' : ''}`}
          >
            {currentStep > 1 ? <span className="oj-step-check">✓</span> : null}
            <span>1. Hoàn thiện hồ sơ</span>
          </div>
          <span className="oj-step-dot">•</span>
          <div
            className={`oj-step-item ${currentStep === 2 ? 'active' : ''} ${currentStep > 2 ? 'completed' : ''}`}
          >
            {currentStep > 2 ? <span className="oj-step-check">✓</span> : null}
            <span>2. Sàng lọc</span>
          </div>
          <span className="oj-step-dot">•</span>
          <div
            className={`oj-step-item ${currentStep === 3 ? 'active' : ''} ${currentStep > 3 ? 'completed' : ''}`}
          >
            {currentStep > 3 ? <span className="oj-step-check">✓</span> : null}
            <span>3. Ý nghĩa kết quả</span>
          </div>
          <span className="oj-step-dot">•</span>
          <div className={`oj-step-item ${currentStep === 4 ? 'active' : ''}`}>
            <span>{isReassessment ? '4. Nhìn lại' : '4. Gợi ý hỗ trợ'}</span>
          </div>
        </nav>

        {/* Right Header: Support & Avatar */}
        <div className="oj-header-right">
          <button
            type="button"
            className="oj-crisis-pill"
            onClick={() => setShowSafetyModal(true)}
          >
            <LifeBuoy size={16} />
            <span>Hỗ trợ an toàn</span>
          </button>
          <div
            className="oj-user-avatar"
            title={displayName || 'Tài khoản của bạn'}
          >
            <span>{userInitial}</span>
          </div>
        </div>
      </header>

      {/* Main Content Body */}
      <main className={`oj-main${currentStep === 2 ? ' oj-main-river' : ''}`}>
        {/* ================================================================= */}
        {/* STEP 1: HOÀN THIỆN HỒ SƠ                                         */}
        {/* ================================================================= */}
        {currentStep === 1 && (
          <div className="oj-container-narrow">
            <div className="oj-top-indicator">
              <span className="oj-badge-dot">• GIAI ĐOẠN NHẬP MÔN AN TOÀN</span>
              <div className="oj-step-info-right">
                <span className="oj-step-counter">Bước 1/4: Hồ sơ của bạn</span>
                <div className="oj-progress-pill">
                  <div className="oj-progress-fill" style={{ width: '25%' }} />
                </div>
                <span className="oj-percent-text">25%</span>
              </div>
            </div>

            <div className="oj-card">
              <h1 className="oj-card-title">
                Chào mừng bạn đến với MentalBridge. Hãy hoàn thiện hồ sơ của
                bạn.
              </h1>
              <p className="oj-card-subtitle">
                Ba thông tin này cũng nằm ở trang Hồ sơ, bạn sửa được bất cứ lúc
                nào.
              </p>

              <form onSubmit={handleSaveProfile} noValidate>
                {/* Basic info */}
                <div className="oj-section-title">
                  <span>Thông tin nhận diện cơ bản</span>
                </div>

                <div className="oj-grid-2">
                  <div className="oj-field">
                    <label htmlFor="oj-name-input" className="oj-label">
                      Tên gọi thân mật / Biệt danh *
                    </label>
                    <div className="oj-input-wrapper">
                      <User className="oj-input-icon" />
                      <input
                        id="oj-name-input"
                        type="text"
                        className="oj-input"
                        placeholder="Ví dụ: Hoàng Lan, An Nhiên, Minh Triết..."
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        required
                      />
                    </div>
                    {profileErrors.displayName ? (
                      <span className="oj-error-text">
                        {profileErrors.displayName}
                      </span>
                    ) : (
                      <span className="oj-field-hint">
                        Bạn có thể dùng biệt danh.
                      </span>
                    )}
                  </div>

                  <div className="oj-field">
                    <label htmlFor="oj-birth-input" className="oj-label">
                      Năm sinh / Độ tuổi *
                    </label>
                    <div className="oj-input-wrapper">
                      <Calendar className="oj-input-icon" />
                      <input
                        id="oj-birth-input"
                        type="number"
                        className="oj-input"
                        placeholder="Ví dụ: 1996"
                        value={birthYear}
                        onChange={(e) => setBirthYear(e.target.value)}
                        min={1920}
                        max={new Date().getFullYear() - 18}
                        required
                      />
                    </div>
                    {profileErrors.birthYear && (
                      <span className="oj-error-text">
                        {profileErrors.birthYear}
                      </span>
                    )}
                  </div>
                </div>

                <div className="oj-grid-2">
                  <div className="oj-field">
                    <label className="oj-label">Giới tính</label>
                    <div className="oj-gender-group">
                      <button
                        type="button"
                        className={`oj-gender-btn ${gender === 'FEMALE' ? 'active' : ''}`}
                        onClick={() => setGender('FEMALE')}
                      >
                        <span>♀</span> Nữ
                      </button>
                      <button
                        type="button"
                        className={`oj-gender-btn ${gender === 'MALE' ? 'active' : ''}`}
                        onClick={() => setGender('MALE')}
                      >
                        <span>♂</span> Nam
                      </button>
                      <button
                        type="button"
                        className={`oj-gender-btn ${gender === 'OTHER' ? 'active' : ''}`}
                        onClick={() => setGender('OTHER')}
                      >
                        <span>⚧</span> Khác/Ẩn
                      </button>
                    </div>
                  </div>
                </div>

                {/* Safety / Callout Banner */}
                <div className="oj-callout">
                  <div className="oj-callout-icon">
                    <Shield size={20} />
                  </div>
                  <div className="oj-callout-content">
                    <div className="oj-callout-title">Bước tiếp theo</div>
                    <div className="oj-callout-text">
                      Sau khi lưu, bạn làm bài sàng lọc đầu tiên gồm PHQ-9 (9
                      câu) và GAD-7 (7 câu).
                    </div>
                  </div>
                </div>

                {/* Bottom Action Bar */}
                <div className="oj-card-bottom">
                  <button
                    type="submit"
                    className="oj-btn-primary"
                    disabled={submitting}
                  >
                    <span>
                      Lưu thông tin &amp; Bắt đầu bài sàng lọc đầu tiên
                    </span>
                    <ArrowRight size={17} />
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* STEP 2: BÀI SÀNG LỌC CHUẨN HÓA (PHQ-9 & GAD-7 GIAO DIỆN GỐC)      */}
        {/* ================================================================= */}
        {currentStep === 2 && activeQuestion && (
          <div className="sr-flow">
            {/* River map: the boat sails one station per question and Mầm rides along. */}
            <div
              className="sr-map-col sr-rise"
              style={{ '--sr-i': 0 } as React.CSSProperties}
            >
              <ScreeningRiverStage
                stepIndex={stepIndex}
                answered={answeredStations}
                calm={isCalmMode(phq9Answers.phq9_9) || calmFromCare}
                submitting={submitting}
                submitFailed={submitFailed}
                pickTick={pickTick}
                mamVisible={!showSafetyModal}
                reducedMotion={reducedMotion}
                finishing={
                  submitting &&
                  assessmentPhase === 'GAD7' &&
                  isLastQuestionOfCurrent
                }
                startAtDock={resumedPhq9 !== null}
                onCrossed={() => setCrossing(false)}
              />
            </div>

            <div className="sr-side">
              <div
                className="sr-parts sr-rise"
                style={{ '--sr-i': 1 } as React.CSSProperties}
              >
                {SCREENING_PARTS.map((part) => {
                  const active = assessmentPhase === part.phase
                  const stations = Array.from(
                    { length: part.count },
                    (_, i) => part.first + i,
                  )
                  const done =
                    !active &&
                    stations.every((station) =>
                      answeredStations.includes(station),
                    )
                  return (
                    <div
                      key={part.phase}
                      className={`sr-part${active ? ' active' : ''}${done ? ' done' : ''}`}
                      data-part={part.number}
                    >
                      <div className="sr-part-head">
                        <div className="sr-num">{part.number}</div>
                        <div>{part.title}</div>
                        <div className="sr-part-meta">
                          {part.label} · {part.count} câu
                        </div>
                        <svg
                          className="sr-check"
                          viewBox="0 0 20 20"
                          aria-hidden="true"
                        >
                          <circle cx="10" cy="10" r="10" fill="#1e5b47" />
                          <path
                            d="M5.5 10.5l3 3 6-6.5"
                            stroke="#fff"
                            strokeWidth="2.2"
                            fill="none"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </div>
                      <div
                        className="sr-ticks"
                        {...(active
                          ? {
                              role: 'progressbar',
                              'aria-label': 'Tiến độ bài sàng lọc',
                              'aria-valuemin': 1,
                              'aria-valuemax': part.count,
                              'aria-valuenow': questionIndex + 1,
                              'aria-valuetext': `Câu ${questionIndex + 1} trên ${part.count}`,
                            }
                          : { 'aria-hidden': true })}
                      >
                        {stations.map((station) => (
                          <div
                            key={station}
                            className={`sr-tick${answeredStations.includes(station) ? ' done' : ''}${!crossing && station === stepIndex ? ' cur' : ''}`}
                          />
                        ))}
                      </div>
                    </div>
                  )
                })}
              </div>

              <AnimatePresence mode="wait" initial={false}>
                {crossing ? (
                  <motion.section
                    key="change"
                    className="sr-dock sr-change"
                    role="status"
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                  >
                    <div className="sr-change-row">
                      <svg
                        width="44"
                        height="44"
                        viewBox="0 0 44 44"
                        fill="none"
                        stroke="#1e5b47"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <motion.circle
                          cx="22"
                          cy="22"
                          r="19"
                          strokeWidth="3"
                          initial={{ pathLength: 0 }}
                          animate={{ pathLength: 1 }}
                          transition={{
                            duration: 0.6,
                            ease: [0.16, 1, 0.3, 1],
                          }}
                        />
                        <motion.path
                          d="M13 23l6 6 12-13"
                          strokeWidth="3.2"
                          initial={{ pathLength: 0 }}
                          animate={{ pathLength: 1 }}
                          transition={{
                            duration: 0.4,
                            delay: 0.45,
                            ease: [0.16, 1, 0.3, 1],
                          }}
                        />
                      </svg>
                      <div>
                        <b>Xong phần 1 · Tâm trạng</b>
                        <div>Bạn đã trả lời đủ 9 câu.</div>
                      </div>
                    </div>
                    <div className="sr-change-line" aria-hidden="true" />
                    <motion.div
                      className="sr-change-row"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.5,
                        delay: 0.9,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                    >
                      <div className="sr-numbig">2</div>
                      <div>
                        <b>Phần 2 · Lo âu</b>
                        <div>
                          7 câu về cảm giác lo lắng, bồn chồn trong 14 ngày gần
                          đây.
                        </div>
                      </div>
                    </motion.div>
                  </motion.section>
                ) : (
                  <motion.section
                    key="question"
                    className="sr-dock"
                    aria-labelledby="care-questionnaire-title"
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                  >
                    <h1 id="care-questionnaire-title" className="sr-sr">
                      {assessmentPhase === 'PHQ9'
                        ? 'PHQ-9 — Sàng lọc triệu chứng'
                        : 'GAD-7 — Sàng lọc triệu chứng lo âu'}
                    </h1>
                    <div className="sr-kicker">
                      Phần {activePart.number} · {activePart.title} · Câu{' '}
                      {questionIndex + 1}/{activePart.count}
                    </div>
                    <div className="sr-hint">
                      Chọn theo trải nghiệm 14 ngày gần đây. Bạn đổi được đáp án
                      trước khi nộp.
                    </div>

                    <fieldset className="sr-question" key={activeQuestion.id}>
                      <legend>
                        <h2
                          tabIndex={-1}
                          ref={(heading) => {
                            if (heading && focusQuestionRef.current) {
                              focusQuestionRef.current = false
                              heading.focus({ preventScroll: true })
                            }
                          }}
                        >
                          {activeQuestion.prompt}
                        </h2>
                      </legend>
                      <div className="sr-options">
                        {activeOptions.map((option) => {
                          const isSelected = activeAnswer === option.value
                          return (
                            <label
                              key={option.value}
                              className={`sr-option${isSelected ? ' selected' : ''}`}
                              onClick={() =>
                                handleSelectCurrentAnswer(option.value)
                              }
                            >
                              <input
                                type="radio"
                                name={`question-${activeQuestion.id}`}
                                value={option.value}
                                checked={isSelected}
                                onChange={() =>
                                  handleSelectCurrentAnswer(option.value)
                                }
                              />
                              <i aria-hidden="true" />
                              <OptionLabel
                                label={option.label}
                                value={option.value}
                              />
                            </label>
                          )
                        })}
                      </div>
                    </fieldset>

                    {submitFailed && isLastQuestionOfCurrent && (
                      <div
                        className="oj-plan-error oj-submit-error"
                        role="alert"
                      >
                        Chưa gửi được câu trả lời. Câu trả lời của bạn vẫn còn
                        đây, hãy bấm lại để thử.
                      </div>
                    )}
                    <footer className="care-question-actions sr-actions">
                      <button
                        className="btn btn-ghost"
                        type="button"
                        disabled={
                          (assessmentPhase === 'PHQ9' && questionIndex === 0) ||
                          (assessmentPhase === 'GAD7' &&
                            questionIndex === 0 &&
                            resumedPhq9 !== null) ||
                          submitting
                        }
                        onClick={handlePreviousQuestion}
                      >
                        ← Câu trước
                      </button>

                      {isLastQuestionOfCurrent ? (
                        assessmentPhase === 'PHQ9' && !resumedGad7 ? (
                          <button
                            className="btn btn-primary"
                            type="button"
                            disabled={activeAnswer === undefined || submitting}
                            onClick={handleCompletePhq9AndStartGad7}
                          >
                            {submitting
                              ? 'Đang chuẩn bị GAD-7…'
                              : 'Lưu PHQ-9 và tiếp tục sang GAD-7 →'}
                          </button>
                        ) : (
                          <button
                            className="btn btn-primary"
                            type="button"
                            disabled={activeAnswer === undefined || submitting}
                            onClick={handleSubmitAllAssessments}
                          >
                            {submitting
                              ? 'Đang tổng hợp kết quả…'
                              : 'Nộp bài & Xem phân tích ý nghĩa kết quả →'}
                          </button>
                        )
                      ) : (
                        <button
                          className="btn btn-primary"
                          type="button"
                          disabled={activeAnswer === undefined}
                          onClick={handleNextQuestion}
                        >
                          Câu tiếp theo →
                        </button>
                      )}
                    </footer>
                  </motion.section>
                )}
              </AnimatePresence>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* STEP 3: Ý NGHĨA KẾT QUẢ LÂM SÀNG (ĐẦY ĐỦ CẢ PHQ-9 VÀ GAD-7)         */}
        {/* ================================================================= */}
        {currentStep === 3 && (
          <div className="oj-container-narrow">
            <div className="oj-top-indicator">
              <span className="oj-badge-dot">• Ý NGHĨA KẾT QUẢ LÂM SÀNG</span>
              <div className="oj-step-info-right">
                <span className="oj-step-counter">
                  Bước 3/4: Thấu hiểu trạng thái tâm trí hiện tại của bạn
                </span>
                <div className="oj-progress-pill">
                  <div className="oj-progress-fill" style={{ width: '75%' }} />
                </div>
                <span className="oj-percent-text">75%</span>
              </div>
            </div>

            {/* Item 9 answered above zero: the safety pathway comes first (phq9 safety policy). */}
            {((phq9Answers.phq9_9 ?? 0) > 0 ||
              resumedPhq9?.item9Positive ||
              resultTier === 'SAFETY_FOLLOW_UP_RECOMMENDED') && (
              <section
                className="oj-callout oj-safety-result"
                aria-labelledby="oj-safety-result-title"
              >
                <div className="oj-callout-icon">
                  <Shield size={20} />
                </div>
                <div className="oj-callout-content">
                  <h2 id="oj-safety-result-title" className="oj-callout-title">
                    Có câu trả lời cần bạn lưu ý
                  </h2>
                  <p className="oj-callout-text">
                    Ở câu 9, bạn cho biết có lúc nghĩ đến cái chết hoặc tự làm
                    tổn thương bản thân. Bạn có thể xem các nơi hỗ trợ phù hợp
                    ngay bây giờ.
                  </p>
                  <Link
                    href="/safety-directory?trigger=positive-item-9"
                    className="oj-btn-primary oj-safety-result-link"
                  >
                    Xem hỗ trợ trong khu vực đã chọn
                  </Link>
                </div>
              </section>
            )}

            {/* DUAL SCORE CARDS: PHQ-9 AND GAD-7 */}
            <div className="oj-score-grid">
              {/* PHQ-9 Result Card */}
              <div className="oj-score-card">
                <div className="oj-score-left">
                  <div className="oj-score-badge">
                    <span>Chuẩn thang đo quốc tế PHQ-9</span>
                  </div>
                  <h2 className="oj-score-title">
                    {phq9Score} / 27 Điểm — Mức độ{' '}
                    {phq9LevelInfo.levelLabel.toLowerCase()}
                  </h2>
                  <div className="oj-score-subcode">
                    PHQ-9 DEPRESSION &amp; MOOD SCREENING
                  </div>

                  <div className="oj-scale-strip">
                    <div
                      className={`oj-scale-segment ${phq9LevelInfo.activeSegment === 0 ? 'active' : ''}`}
                    >
                      Tối thiểu (0–4)
                    </div>
                    <div
                      className={`oj-scale-segment ${phq9LevelInfo.activeSegment === 1 ? 'active' : ''}`}
                    >
                      Nhẹ (5–9)
                    </div>
                    <div
                      className={`oj-scale-segment ${phq9LevelInfo.activeSegment === 2 ? 'active' : ''}`}
                    >
                      Trung bình (10–14)
                    </div>
                    <div
                      className={`oj-scale-segment ${phq9LevelInfo.activeSegment === 3 ? 'active' : ''}`}
                    >
                      Khá nặng – Nặng (15–27)
                    </div>
                  </div>
                  <p className="oj-score-summary">{phq9LevelInfo.summary}</p>
                </div>

                <div className="oj-score-right">
                  <div className="oj-gauge-circle">
                    <svg className="oj-gauge-svg" viewBox="0 0 100 100">
                      <circle
                        cx="50"
                        cy="50"
                        r="42"
                        className="oj-gauge-track"
                      />
                      <circle
                        cx="50"
                        cy="50"
                        r="42"
                        className="oj-gauge-bar"
                        style={{
                          strokeDasharray: '264',
                          strokeDashoffset: `${264 - (264 * Math.min(phq9Score, 27)) / 27}`,
                          stroke: phq9LevelInfo.color,
                        }}
                      />
                    </svg>
                    <div className="oj-gauge-number-box">
                      <span className="oj-gauge-val">{phq9Score}</span>
                      <span className="oj-gauge-max">/ 27</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* GAD-7 Result Card */}
              <div className="oj-score-card">
                <div className="oj-score-left">
                  <div className="oj-score-badge">
                    <span>Chuẩn thang đo quốc tế GAD-7</span>
                  </div>
                  <h2 className="oj-score-title">
                    {gad7Score} / 21 Điểm — Mức độ{' '}
                    {gad7LevelInfo.levelLabel.toLowerCase()}
                  </h2>
                  <div className="oj-score-subcode">
                    MODERATE GENERALIZED ANXIETY SCORE
                  </div>

                  <div className="oj-scale-strip">
                    <div
                      className={`oj-scale-segment ${gad7LevelInfo.activeSegment === 0 ? 'active' : ''}`}
                    >
                      Tối thiểu (0–4)
                    </div>
                    <div
                      className={`oj-scale-segment ${gad7LevelInfo.activeSegment === 1 ? 'active' : ''}`}
                    >
                      Nhẹ (5–9)
                    </div>
                    <div
                      className={`oj-scale-segment ${gad7LevelInfo.activeSegment === 2 ? 'active' : ''}`}
                    >
                      Vừa (10–14)
                    </div>
                    <div
                      className={`oj-scale-segment ${gad7LevelInfo.activeSegment === 3 ? 'active' : ''}`}
                    >
                      Nặng (15–21)
                    </div>
                  </div>
                  <p className="oj-score-summary">{gad7LevelInfo.summary}</p>
                </div>

                <div className="oj-score-right">
                  <div className="oj-gauge-circle">
                    <svg className="oj-gauge-svg" viewBox="0 0 100 100">
                      <circle
                        cx="50"
                        cy="50"
                        r="42"
                        className="oj-gauge-track"
                      />
                      <circle
                        cx="50"
                        cy="50"
                        r="42"
                        className="oj-gauge-bar"
                        style={{
                          strokeDasharray: '264',
                          strokeDashoffset: `${264 - (264 * Math.min(gad7Score, 21)) / 21}`,
                          stroke: gad7LevelInfo.color,
                        }}
                      />
                    </svg>
                    <div className="oj-gauge-number-box">
                      <span className="oj-gauge-val">{gad7Score}</span>
                      <span className="oj-gauge-max">/ 21</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Clinical Meaning Section */}
            <div className="oj-section-title" style={{ marginTop: 12 }}>
              <span>Ý nghĩa kết quả</span>
            </div>

            <div className="oj-clinical-grid">
              <div className="oj-clinical-card">
                <div className="oj-clinical-head">
                  <Zap size={18} className="oj-clinical-icon" />
                  <span className="oj-clinical-title">
                    Cơ chế giao cảm cảnh giác cao
                  </span>
                </div>
                <p className="oj-clinical-desc">
                  Hệ thần kinh thực vật đang duy trì trạng thái ứng phó liên
                  tục, khiến bạn dễ cảm thấy căng cơ, hồi hộp và khó thư giãn
                  hoàn toàn sau những giờ làm việc.
                </p>
              </div>

              <div className="oj-clinical-card">
                <div className="oj-clinical-head">
                  <Moon size={18} className="oj-clinical-icon" />
                  <span className="oj-clinical-title">
                    Ảnh hưởng nhịp sinh học &amp; ngủ
                  </span>
                </div>
                <p className="oj-clinical-desc">
                  Tâm trạng và sự bận tâm đang tác động nhẹ lên chất lượng giấc
                  ngủ sâu và độ tập trung ban ngày, tạo cảm giác mệt mỏi tích tụ
                  dù không vận động nặng.
                </p>
              </div>
            </div>

            {/* Specialist comfort box */}
            <div className="oj-reassurance-box">
              <Heart size={20} className="oj-reassurance-icon" />
              <div>
                <strong>Thông điệp an ủi từ đội ngũ chuyên gia:</strong> Đây là
                chỉ số lượng giá khoa học mang tính định hướng chăm sóc, hoàn
                toàn không phải là một phán xét tiêu cực hay chẩn đoán bệnh lý
                cố định. Trạng thái này rất phổ biến và hoàn toàn có thể điều
                hòa hiệu quả bằng các phương pháp can thiệp hành vi và kế hoạch
                chăm sóc phù hợp.
              </div>
            </div>

            {/* Quick action bar */}
            <div className="oj-review-action-bar">
              <button
                type="button"
                className="oj-text-action-btn"
                onClick={() => {
                  setReviewTab('PHQ9')
                  setShowReviewModal(true)
                }}
              >
                <FileText size={16} />
                <span>Xem lại chi tiết câu trả lời (PHQ-9 &amp; GAD-7)</span>
              </button>

              <button
                type="button"
                className="oj-text-action-btn"
                onClick={handleRetakeAssessment}
              >
                <RotateCcw size={16} />
                <span>Làm lại bài sàng lọc</span>
              </button>
            </div>

            {/* The 14-day focus goal (mam-v3): the first screening's result, never a SAFETY one. */}
            {!isReassessment &&
              !focusSkipped &&
              accountId &&
              (resultTier === 'SELF_GUIDED_SUPPORT' ||
                resultTier === 'PROFESSIONAL_SUPPORT_RECOMMENDED') && (
                <div className="oj-focus-slot">
                  <MamFocusPicker
                    accountId={accountId}
                    onSkip={() => {
                      setFocusSkipped(true)
                      continueRef.current?.focus()
                    }}
                  />
                </div>
              )}

            {/* CTA to Step 4 (reassessment) or the Support Guide (initial check) */}
            <div className="oj-cta-center-box">
              <button
                ref={continueRef}
                type="button"
                className="oj-btn-primary oj-btn-large"
                disabled={submitting}
                onClick={handleContinue}
              >
                <Sparkles size={18} />
                <span>
                  {isReassessment
                    ? 'Xem nhìn lại 14 ngày →'
                    : submitting
                      ? 'Đang mở gợi ý hỗ trợ…'
                      : guideFailed
                        ? 'Thử lại xem gợi ý hỗ trợ'
                        : 'Xem gợi ý hỗ trợ'}
                </span>
              </button>
              {guideFailed && (
                <div className="oj-plan-error" role="alert">
                  Chưa mở được gợi ý hỗ trợ. Kết quả sàng lọc của bạn vẫn được
                  lưu. Bạn hãy thử lại.
                </div>
              )}
              <span className="oj-cta-note">
                {isReassessment
                  ? 'Kết quả này sẽ được đặt cạnh những gì bạn đã chia sẻ trong 14 ngày qua. Kế hoạch của bạn chưa thay đổi.'
                  : `Dựa trên kết quả PHQ-9 (${phq9Score}đ) và GAD-7 (${gad7Score}đ), gợi ý hỗ trợ sẽ chỉ ra những bước tiếp theo phù hợp với bạn.`}
              </span>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* STEP 4: KẾ HOẠCH HỖ TRỢ VÀ HOÀN TẤT VỀ DASHBOARD                   */}
        {/* ================================================================= */}
        {currentStep === 4 && isReassessment && (
          <div className="oj-container-narrow">
            <div className="oj-top-indicator">
              <span className="oj-step-counter">
                Bước 4/4: Nhìn lại chặng vừa qua
              </span>
              <div className="oj-step-info-right">
                <div className="oj-progress-pill">
                  <div className="oj-progress-fill" style={{ width: '100%' }} />
                </div>
                <span className="oj-percent-text">100%</span>
              </div>
            </div>
            <ReassessmentReview
              planReview={planReview}
              footer={
                planReview || planState === 'known' ? (
                  <>
                    <Link
                      href={
                        hasPlan || planReview
                          ? '/support-plan?review=open'
                          : '/dashboard'
                      }
                      className="oj-btn-primary oj-btn-large oj-review-next"
                    >
                      {hasPlan || planReview
                        ? 'Xem lại kế hoạch →'
                        : 'Về trang tổng quan →'}
                    </Link>
                    <Link href="/nhin-lai" className="rr-link">
                      Xem phiếu chặng vừa qua
                    </Link>
                  </>
                ) : planState === 'failed' ? (
                  <div className="oj-plan-error" role="alert">
                    Chưa kiểm tra được kế hoạch của bạn.{' '}
                    <button
                      type="button"
                      className="oj-text-action-btn"
                      onClick={() => {
                        setPlanState('loading')
                        setPlanAttempt((value) => value + 1)
                      }}
                    >
                      Thử lại
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled
                    aria-busy="true"
                    className="oj-btn-primary oj-btn-large oj-review-next"
                  >
                    Đang kiểm tra kế hoạch…
                  </button>
                )
              }
            />
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="oj-footer">
        <div className="oj-footer-links-row">
          <Link href="/privacy">Chính sách quyền riêng tư</Link>
          <button type="button" onClick={() => router.push('/dashboard')}>
            Thoát an toàn
          </button>
        </div>
      </footer>

      {/* ========================================================= */}
      {/* MODAL: Xem lại chi tiết câu trả lời (PHQ-9 & GAD-7)       */}
      {/* ========================================================= */}
      {showReviewModal && (
        <div
          className="oj-modal-overlay"
          onClick={() => setShowReviewModal(false)}
        >
          <div className="oj-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="oj-modal-head">
              <h3 className="oj-modal-title">Chi tiết câu trả lời sàng lọc</h3>
              <button
                type="button"
                className="oj-modal-close"
                onClick={() => setShowReviewModal(false)}
                aria-label="Đóng"
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Tabs: PHQ-9 & GAD-7 */}
            <div
              style={{
                display: 'flex',
                gap: 10,
                padding: '14px 24px 0',
                borderBottom: '1px solid #e2ede7',
              }}
            >
              <button
                type="button"
                style={{
                  padding: '8px 16px',
                  border: 'none',
                  background: 'none',
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: 'pointer',
                  borderBottom:
                    reviewTab === 'PHQ9'
                      ? '2px solid #1e5646'
                      : '2px solid transparent',
                  color: reviewTab === 'PHQ9' ? '#1e5646' : '#6d8479',
                }}
                onClick={() => setReviewTab('PHQ9')}
              >
                PHQ-9 ({phq9Score}/27 điểm)
              </button>
              <button
                type="button"
                style={{
                  padding: '8px 16px',
                  border: 'none',
                  background: 'none',
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: 'pointer',
                  borderBottom:
                    reviewTab === 'GAD7'
                      ? '2px solid #1e5646'
                      : '2px solid transparent',
                  color: reviewTab === 'GAD7' ? '#1e5646' : '#6d8479',
                }}
                onClick={() => setReviewTab('GAD7')}
              >
                GAD-7 ({gad7Score}/21 điểm)
              </button>
            </div>

            <div className="oj-modal-body">
              {reviewTab === 'PHQ9' ? (
                <>
                  <p style={{ marginBottom: 16, color: '#63776e' }}>
                    Tổng điểm PHQ-9: <strong>{phq9Score} / 27</strong> — Mức độ:{' '}
                    <strong>{phq9LevelInfo.levelLabel}</strong>
                  </p>
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 12,
                    }}
                  >
                    {PHQ9_QUESTIONS.map((q) => {
                      const val = phq9Answers[q.id]
                      const opt = PHQ9_OPTIONS.find((o) => o.value === val)
                      return (
                        <div
                          key={q.id}
                          style={{
                            padding: 12,
                            background: '#f8faf9',
                            borderRadius: 10,
                            border: '1px solid #e2ede7',
                          }}
                        >
                          <div
                            style={{
                              fontWeight: 600,
                              fontSize: 13.5,
                              color: '#16332a',
                              marginBottom: 4,
                            }}
                          >
                            {q.itemNumber}. {q.prompt}
                          </div>
                          <div
                            style={{
                              fontSize: 12.5,
                              color: '#1e5646',
                              fontWeight: 500,
                            }}
                          >
                            Đáp án đã chọn:{' '}
                            <strong>
                              {opt?.label ?? 'Chưa chọn'} ({val ?? 0} điểm)
                            </strong>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </>
              ) : (
                <>
                  <p style={{ marginBottom: 16, color: '#63776e' }}>
                    Tổng điểm GAD-7: <strong>{gad7Score} / 21</strong> — Mức độ:{' '}
                    <strong>{gad7LevelInfo.levelLabel}</strong>
                  </p>
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 12,
                    }}
                  >
                    {GAD7_QUESTIONS.map((q) => {
                      const val = gad7Answers[q.id]
                      const opt = GAD7_OPTIONS.find((o) => o.value === val)
                      return (
                        <div
                          key={q.id}
                          style={{
                            padding: 12,
                            background: '#f8faf9',
                            borderRadius: 10,
                            border: '1px solid #e2ede7',
                          }}
                        >
                          <div
                            style={{
                              fontWeight: 600,
                              fontSize: 13.5,
                              color: '#16332a',
                              marginBottom: 4,
                            }}
                          >
                            {q.itemNumber}. {q.prompt}
                          </div>
                          <div
                            style={{
                              fontSize: 12.5,
                              color: '#1e5646',
                              fontWeight: 500,
                            }}
                          >
                            Đáp án đã chọn:{' '}
                            <strong>
                              {opt?.label ?? 'Chưa chọn'} ({val ?? 0} điểm)
                            </strong>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </>
              )}
            </div>
            <div className="oj-modal-foot">
              <button
                type="button"
                className="oj-btn-primary"
                onClick={() => setShowReviewModal(false)}
              >
                Đóng xem lại
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: Hỗ trợ an toàn khẩn cấp                            */}
      {/* ========================================================= */}
      {showSafetyModal && (
        <div
          className="oj-modal-overlay"
          onClick={() => setShowSafetyModal(false)}
        >
          <div className="oj-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="oj-modal-head">
              <h3 className="oj-modal-title">Đường dây nóng hỗ trợ khẩn cấp</h3>
              <button
                type="button"
                className="oj-modal-close"
                onClick={() => setShowSafetyModal(false)}
                aria-label="Đóng"
              >
                <X size={20} />
              </button>
            </div>
            <div className="oj-modal-body">
              <p>
                Nếu bạn hoặc người thân đang ở trong trạng thái nguy hiểm hoặc
                có ý nghĩ tự thương, hãy liên hệ ngay với các đơn vị trợ giúp y
                tế sau:
              </p>
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                  marginTop: 14,
                }}
              >
                <div
                  style={{
                    padding: 14,
                    background: '#fef2f2',
                    border: '1px solid #fee2e2',
                    borderRadius: 10,
                  }}
                >
                  <strong style={{ color: '#991b1b' }}>
                    Đường dây nóng Ngày Mai:
                  </strong>{' '}
                  <span
                    style={{ fontSize: 16, fontWeight: 700, color: '#b91c1c' }}
                  >
                    096 306 1414
                  </span>
                  <p
                    style={{
                      margin: '4px 0 0',
                      fontSize: 13,
                      color: '#7f1d1d',
                    }}
                  >
                    Tư vấn miễn phí và lắng nghe khủng hoảng trầm cảm.
                  </p>
                </div>
                <div
                  style={{
                    padding: 14,
                    background: '#f0fdf4',
                    border: '1px solid #dcfce7',
                    borderRadius: 10,
                  }}
                >
                  <strong style={{ color: '#166534' }}>
                    Cấp cứu y tế 115:
                  </strong>{' '}
                  <span
                    style={{ fontSize: 16, fontWeight: 700, color: '#15803d' }}
                  >
                    115
                  </span>
                  <p
                    style={{
                      margin: '4px 0 0',
                      fontSize: 13,
                      color: '#14532d',
                    }}
                  >
                    Hỗ trợ cấp cứu khẩn cấp 24/7 trên toàn quốc.
                  </p>
                </div>
              </div>
            </div>
            <div className="oj-modal-foot">
              <button
                type="button"
                className="oj-btn-primary"
                onClick={() => setShowSafetyModal(false)}
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
