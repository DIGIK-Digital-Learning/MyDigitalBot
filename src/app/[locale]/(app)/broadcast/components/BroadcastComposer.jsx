import UsageCounter from "@/app/components/UsageCounter/UsageCounter";

import MessageComposer from "./MessageComposer";
import PhoneComposer from "./PhoneComposer";
import StartMenu from "./StartMenu";
import QuizComposer from "./QuizComposer";
import SurveyComposer from "./SurveyComposer";
import OpenQuestionComposer from "./OpenQuestionComposer";
import SchedulePanel from "./panels/SchedulePanel";
import TrackedLinksPanel from "./panels/TrackedLinksPanel";
import ChainMessagesBar from "./ChainMessagesBar";
import ChainDelayTools from "./ChainDelayTools";

/*
 * Coluna da esquerda: o menu de arranque ou o telemóvel do tipo de mensagem
 * escolhido, com o calendário e o painel dos links.
 */
export default function BroadcastComposer({ broadcast }) {
  const {
    translation,
    channel,
    activeToolPanel,
    sampleName,
    previewTime,
    planLimits,
    planUsage,
    limits,
    scheduledFull,
    composerWarning,
    fileWarning,
    messageType,
    chain,
    content,
    links,
    composerTools,
    groups,
    schedule,
    actions,
  } = broadcast;

  const {
    setComposeMode,
    showStartMenu,
    isSurveyMode,
    isQuizMode,
    isOpenQuestionMode,
  } = messageType;
  const { chainMode, activeChainStep, activeChainStepIndex } = chain;
  const { chainQuestionKind } = content;
  const variant = content.isWhatsapp ? "whatsapp" : "teams";
  const sending = actions.sending;

  const chainDelayTools = chainMode ? (
    <ChainDelayTools
      activeChainStepIndex={activeChainStepIndex}
      activeChainStep={activeChainStep}
      onChangeDelayPart={chain.updateChainStepDelayPart}
      translation={translation}
    />
  ) : null;

  const schedulePanel = (
    <SchedulePanel
      scheduledFor={schedule.scheduledFor}
      setScheduledFor={schedule.setScheduledFor}
      scheduleInvalid={schedule.scheduleInvalid}
      browserTimeZone={schedule.browserTimeZone}
      translation={translation}
      usage={
        chainMode ? null : (
          <UsageCounter
            used={planUsage?.scheduledMessages}
            limit={planLimits?.scheduledMessages}
            label={translation("Plans.usage.scheduledLabel")}
            hint={translation("Plans.usage.scheduledHint")}
          />
        )
      }
      limitWarning={
        scheduledFull
          ? translation("Plans.limits.scheduled", {
              limit: planLimits.scheduledMessages,
            })
          : null
      }
    />
  );

  /* Painel dos links rastreados, igual em todos os tipos de mensagem. */
  const linksPanel =
    activeToolPanel === "links" ? (
      <TrackedLinksPanel
        trackedLinks={content.composerTrackedLinks}
        trackedLinksValid={links.trackedLinksValid}
        addTrackedLink={links.addTrackedLink}
        updateTrackedLink={links.updateTrackedLink}
        removeTrackedLink={links.removeTrackedLink}
        library={links.trackedLinkLibrary}
        onUseLibraryLink={links.addTrackedLinkFromLibrary}
        onDeleteLibraryLink={links.deleteLibraryLink}
        savedLinks={
          planLimits
            ? {
                used: planUsage?.trackedLinks ?? null,
                limit: planLimits.trackedLinks ?? null,
              }
            : null
        }
        bubbleLinkIds={links.linkPreview.bubbles.map((bubble) => bubble.id)}
        onDraftChange={links.setLinkDraftLabel}
        translation={translation}
      />
    ) : null;

  /* #282: na escolha do tipo de mensagem não há calendário. */
  if (showStartMenu) {
    return (
      <StartMenu
        channel={channel}
        onChoose={setComposeMode}
        sampleName={sampleName}
        previewTime={previewTime}
        translation={translation}
      />
    );
  }

  /* O que é comum aos quatro tipos de mensagem. */
  const composerProps = {
    onBack: () => setComposeMode(null),
    activeToolPanel,
    deliveryMode: schedule.deliveryMode,
    setDeliveryMode: schedule.chooseDeliveryMode,
    sending,
    schedulePanel,
    translation,
  };

  const phoneProps = {
    variant,
    contactName: sampleName,
    previewTime,
    tools: composerTools,
    translation,
  };

  if (isSurveyMode) {
    return (
      <MessageComposer
        title={translation("Broadcast.composer.surveyTitle")}
        {...composerProps}
        warning={fileWarning}
        phone={
          <SurveyComposer
            {...phoneProps}
            survey={messageType.survey}
            onChange={messageType.setSurvey}
          />
        }
      >
        {linksPanel}
      </MessageComposer>
    );
  }

  if (isOpenQuestionMode) {
    return (
      <MessageComposer
        title={translation("Broadcast.start.question")}
        {...composerProps}
        warning={fileWarning}
        phone={
          <OpenQuestionComposer
            {...phoneProps}
            question={messageType.openQuestion}
            onChange={messageType.setOpenQuestion}
          />
        }
      >
        {linksPanel}
      </MessageComposer>
    );
  }

  if (isQuizMode) {
    return (
      <MessageComposer
        title={translation("Broadcast.composer.quizTitle")}
        {...composerProps}
        warning={fileWarning}
        phone={
          <QuizComposer
            {...phoneProps}
            quiz={messageType.quiz}
            onChange={messageType.setQuiz}
          />
        }
      >
        {linksPanel}
      </MessageComposer>
    );
  }

  return (
    <MessageComposer
      title={translation("Broadcast.message")}
      {...composerProps}
      hint={chainQuestionKind ? null : translation("Broadcast.composer.hint")}
      warning={composerWarning}
      chainControls={
        groups.isGroupAudience ? null : (
          <ChainMessagesBar
            enabled={chain.readChainsFeatureEnabled}
            chainMode={chainMode}
            setChainMode={chain.setChainMode}
            chainSteps={chain.chainSteps}
            activeChainStepIndex={activeChainStepIndex}
            setActiveChainStepIndex={chain.setActiveChainStepIndex}
            addChainStep={chain.addChainStep}
            duplicateChainStep={chain.duplicateChainStep}
            removeChainStep={chain.removeChainStep}
            activeStepKind={activeChainStep?.kind || "message"}
            onChangeStepKind={(kind) =>
              chain.updateChainStepKind(activeChainStepIndex, kind)
            }
            maxSteps={limits.chainStepsLimit}
            delayContent={chainDelayTools}
            translation={translation}
          />
        )
      }
      phone={
        chainQuestionKind === "quiz" ? (
          <QuizComposer
            {...phoneProps}
            quiz={activeChainStep.quiz}
            onChange={(next) => chain.updateActiveChainStep({ quiz: next })}
          />
        ) : chainQuestionKind === "survey" ? (
          <SurveyComposer
            {...phoneProps}
            survey={activeChainStep.survey}
            onChange={(next) => chain.updateActiveChainStep({ survey: next })}
          />
        ) : chainQuestionKind === "open" ? (
          <OpenQuestionComposer
            {...phoneProps}
            question={activeChainStep.openQuestion}
            onChange={(next) =>
              chain.updateActiveChainStep({ openQuestion: next })
            }
          />
        ) : (
          <PhoneComposer
            channel={channel}
            contactName={sampleName}
            message={content.composerMessage}
            onMessageChange={content.setComposerMessage}
            tools={composerTools}
            previewTime={previewTime}
            translation={translation}
          />
        )
      }
    >
      {linksPanel}
    </MessageComposer>
  );
}
