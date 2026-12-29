"use client";

import PageHeader from "@/app/components/PageHeader/PageHeader";
import { useTranslations } from "next-intl";

import ChatSandbox from "./Chatbox/Chatbox.jsx";
import AssistantDetailsCard from "./components/AssistantDetailsCard";
import AssistantsList from "./components/AssistantsList";
import { DetailSkeleton } from "./components/AssistantsSkeleton";
import CreateAssistantModal from "./components/CreateAssistantModal";
import VectorStoreCard from "./components/VectorStoreCard";
import useAssistantsHub from "./hooks/useAssistantsHub";
import styles from "./assistants.module.css";

export default function AssistantsHub() {
  const translation = useTranslations();
  const hub = useAssistantsHub();
  const { selection, editor, createModal } = hub;
  const { selected } = selection;

  return (
    <div className={styles.page}>
      <div className={styles.pageHead}>
        <PageHeader
          title={translation("Assistants.pageTitle")}
          subtitle={translation("Assistants.pageSubtitle")}
        />
      </div>

      <div className={styles.hub}>
        {/* LEFT LIST */}
        <AssistantsList
          assistants={selection.assistants}
          selectedId={selection.selectedId}
          onSelect={hub.selectAssistant}
          isListLoading={hub.isListLoading}
          usage={hub.usage}
          limits={hub.limits}
          plan={hub.plan}
          assistantsFull={hub.assistantsFull}
          canCreate={Boolean(hub.orgId)}
          onCreate={createModal.openCreate}
        />

        {/* CENTER */}
        <section className={styles.mainCol}>
          {selected ? (
            <>
              <AssistantDetailsCard
                selected={selected}
                editor={editor}
                limits={hub.limits}
              />
              <VectorStoreCard
                selected={selected}
                vectorStore={selection.vectorStore}
                draft={hub.storeDraft}
                actions={hub.storeActions}
                limits={hub.limits}
                acceptFilesWithinLimit={hub.alerts.acceptFilesWithinLimit}
              />
            </>
          ) : hub.isListLoading || selection.detailLoading ? (
            <DetailSkeleton label={translation("Assistants.loading")} />
          ) : (
            <div className={styles.placeholderCard}>
              <p>{translation("Assistants.placeholder")}</p>
            </div>
          )}
        </section>

        {/* RIGHT: live chat */}
        <section className={styles.chatCol}>
          {selected && !hub.authLoading && !hub.orgLoading && (
            /* key: ao trocar de assistente, a conversa de teste recomeça. */
            <ChatSandbox key={selected.id} assistant={selected} />
          )}
        </section>

        <CreateAssistantModal
          orgId={hub.orgId}
          isOpen={createModal.open}
          onClose={createModal.close}
          onCreated={createModal.onCreated}
          scoped
        />
      </div>
    </div>
  );
}
