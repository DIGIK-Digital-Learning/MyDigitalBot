import { useLocale } from "next-intl";
import { Fragment } from "react";
import {
  CalendarClock,
  ChevronDown,
  ChevronRight,
  CircleStop,
  Plus,
} from "lucide-react";
import styles from "../scheduled.module.css";
import { Link } from "@/i18n/navigation";
import {
  canCloseChain,
  creatorLabel,
  formatDateTime,
  isChain,
  isClosedChain,
  previewText,
} from "../lib/scheduled.helpers";
import NewBadge from "@/app/components/NewBadge/NewBadge";
import RowAction, { RowActions } from "@/app/components/RowAction/RowAction";
import { rowClickHandler } from "@/app/components/RowAction/rowClick";
import { SkeletonTable } from "@/app/components/Skeleton/Skeleton";
import usePermissions from "@/app/PermissionsContext";
import { PERMISSIONS } from "@/lib/auth/permissions";

export default function ScheduledTable({
  loading,
  translation,
  filteredItems,
  openViewModal,
  openEditModal,
  canEditItem,
  handleDelete,
  canDeleteItem,
  deletingId,
  isNew = () => false,
  footer = null,
  expandedChains = new Set(),
  onToggleChain = () => {},
  onCloseChain = () => {},
  closingChainId = null,
  onRemoveStep = () => {},
  removingStepKey = null,
  onEditStep = () => {},
}) {
  const locale = useLocale();
  /* Mexer nas agendadas pede scheduled.edit (#247); ver não. */
  const { can, lock } = usePermissions();
  const canManage = can(PERMISSIONS.SCHEDULED_EDIT);
  const manageLock = lock(PERMISSIONS.SCHEDULED_EDIT);

  /* Porque é que o texto de uma mensagem da corrente não se edita (ou null). */
  function stepEditBlockedReason(item, step) {
    if (item.status === "sending" || step.locked) {
      return translation("Chain.stepLockedEdit");
    }
    if (step.hasQuestion) return translation("Chain.questionNoEdit");
    return null;
  }

  /* Porque é que uma mensagem da corrente não se pode tirar (ou null). */
  function stepBlockedReason(item, step) {
    if (item.status === "sending") return translation("Chain.stepLocked");
    if (step.locked) return translation("Chain.stepLocked");
    if (item.chain.stepCount <= 2) return translation("Chain.minSteps");
    return null;
  }

  function statusClassName(status) {
    switch (status) {
      case "scheduled":
        return styles.statusScheduled;
      case "sending":
        return styles.statusSending;
      case "running":
        return styles.statusRunning;
      case "sent":
        return styles.statusSent;
      case "completed":
        return styles.statusSent;
      case "partial":
        return styles.statusPartial;
      case "failed":
        return styles.statusFailed;
      case "stopped":
      case "cancelled":
      case "waiting":
      case "notSent":
        return styles.statusCancelled;
      default:
        return "";
    }
  }
  return (
    <div className={styles.tableCard}>
      {loading ? (
        <SkeletonTable
          columns={7}
          card={false}
          label={translation("Loading")}
        />
      ) : filteredItems.length === 0 ? (
        <div className={styles.stateBox}>
          <CalendarClock aria-hidden className={styles.emptyIcon} />
          <h2 className={styles.emptyTitle}>{translation("Empty.title")}</h2>
          <p className={styles.emptyText}>{translation("Empty.text")}</p>
          <Link href="/broadcast" className={styles.primaryButton}>
            <Plus aria-hidden className={styles.buttonIcon} />
            <span>{translation("NewMessage")}</span>
          </Link>
        </div>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>{translation("Table.message")}</th>
                <th>{translation("Table.channel")}</th>
                <th>{translation("Table.recipients")}</th>
                <th>{translation("Table.scheduledFor")}</th>
                <th>{translation("Table.status")}</th>
                <th>{translation("Table.createdBy")}</th>
                <th>{translation("Table.actions")}</th>
              </tr>
            </thead>

            <tbody>
              {filteredItems.map((item) => {
                const chain = isChain(item) ? item.chain : null;
                const expanded = chain && expandedChains.has(item.id);
                const closed = isClosedChain(item);

                return (
                  <Fragment key={item.id}>
                    {/* #238: a linha faz o mesmo que "Ver" (numa sequência,
                        abre as mensagens na própria tabela). */}
                    <tr
                      className={styles.rowClickable}
                      onClick={rowClickHandler(() =>
                        chain ? onToggleChain(item.id) : openViewModal(item),
                      )}
                    >
                      <td>
                        <div className={styles.messageCell}>
                          <strong
                            className={`${styles.messagePreview} ${
                              chain ? styles.messagePreviewChain : ""
                            }`}
                          >
                            {/* Como nos Links Rastreados: a seta mostra que a
                                linha abre. O clique é o da linha. */}
                            {chain ? (
                              <span className={styles.expandIcon} aria-hidden>
                                {expanded ? (
                                  <ChevronDown size={16} />
                                ) : (
                                  <ChevronRight size={16} />
                                )}
                              </span>
                            ) : null}
                            {/* Abre o mesmo que "Ver" (e é o alvo do teclado). */}
                            <button
                              type="button"
                              className={styles.messageLink}
                              aria-expanded={chain ? expanded : undefined}
                              onClick={() =>
                                chain
                                  ? onToggleChain(item.id)
                                  : openViewModal(item)
                              }
                            >
                              {previewText(item.message)}
                            </button>
                            {/* Agendada desde a última visita a esta página. */}
                            {isNew(item.createdAt) ? <NewBadge /> : null}
                          </strong>
                          {chain ? (
                            <span className={styles.chainTag}>
                              {translation("Chain.tag", {
                                count: chain.stepCount,
                              })}
                            </span>
                          ) : null}
                          <span className={styles.secondaryText}>
                            {item.timezone || "Europe/Lisbon"}
                          </span>
                        </div>
                      </td>

                      <td>
                        <span className={styles.channelBadge}>
                          {translation(`Channels.${item.channel}`)}
                        </span>
                      </td>

                      <td>{item.recipientsCount}</td>

                      <td>
                        {formatDateTime(item.scheduledFor, item.timezone, locale)}
                        {chain && item.status === "running" ? (
                          <span className={styles.chainProgress}>
                            {chain.nextAt
                              ? translation("Chain.next", {
                                  date: formatDateTime(
                                    chain.nextAt,
                                    item.timezone,
                                    locale,
                                  ),
                                })
                              : translation(
                                  chain.waitingLastRead
                                    ? "Chain.lastUnread"
                                    : "Chain.nextAfterRead",
                                )}
                          </span>
                        ) : null}
                        {closed && chain.endedAt ? (
                          <span className={styles.chainProgress}>
                            {translation("Chain.ended", {
                              date: formatDateTime(
                                chain.endedAt,
                                item.timezone,
                                locale,
                              ),
                            })}
                          </span>
                        ) : null}
                      </td>

                      <td>
                        <span
                          className={`${styles.statusPill} ${statusClassName(item.status)}`}
                        >
                          {translation(`Statuses.${item.status}`)}
                        </span>
                        {chain && (item.status === "running" || closed) ? (
                          <span className={styles.chainProgress}>
                            {translation("Chain.progress", {
                              done: chain.recipientsDone,
                              total: chain.recipientCount,
                            })}
                          </span>
                        ) : null}
                      </td>

                      <td
                        className={styles.createdBy}
                        title={creatorLabel(item, translation)}
                      >
                        {creatorLabel(item, translation)}
                      </td>

                      <td>
                        {chain ? (
                          <RowActions
                            label={translation("Table.actions")}
                            className={styles.actions}
                          >
                            {/* Uma sequência abre-se na própria tabela, mensagem a mensagem. */}
                            <RowAction
                              kind="view"
                              label={translation("Actions.view")}
                              onClick={() => onToggleChain(item.id)}
                              aria-expanded={expanded}
                              title={translation(
                                expanded
                                  ? "Chain.hideSteps"
                                  : "Chain.showSteps",
                              )}
                            />
                            {/* Uma que já acabou só se consulta. */}
                            {closed ? null : (
                              <>
                                <RowAction
                                  kind="edit"
                                  label={translation("Actions.edit")}
                                  disabled
                                  title={translation("Chain.noEdit")}
                                />
                                <RowAction
                                  kind="stop"
                                  icon={CircleStop}
                                  danger
                                  label={translation(
                                    item.status === "running"
                                      ? "Chain.stop"
                                      : "Chain.cancel",
                                  )}
                                  onClick={() => onCloseChain(item)}
                                  disabled={
                                    !canManage ||
                                    !canCloseChain(item) ||
                                    closingChainId === item.id
                                  }
                                  {...manageLock}
                                />
                              </>
                            )}
                          </RowActions>
                        ) : (
                          <RowActions
                            label={translation("Table.actions")}
                            className={styles.actions}
                          >
                            <RowAction
                              kind="view"
                              label={translation("Actions.view")}
                              onClick={() => openViewModal(item)}
                            />
                            <RowAction
                              kind="edit"
                              label={translation("Actions.edit")}
                              onClick={() => openEditModal(item)}
                              disabled={!canManage || !canEditItem(item)}
                              {...manageLock}
                            />
                            <RowAction
                              kind="delete"
                              label={translation("Actions.delete")}
                              onClick={() => handleDelete(item)}
                              disabled={
                                !canManage ||
                                !canDeleteItem(item) ||
                                deletingId === item.id
                              }
                              {...manageLock}
                            />
                          </RowActions>
                        )}
                      </td>
                    </tr>

                    {expanded
                      ? chain.steps.map((step) => (
                          <tr key={step.index} className={styles.chainStepRow}>
                            <td colSpan={7}>
                              <div className={styles.chainStep}>
                                <span className={styles.chainStepIndex}>
                                  {translation("Chain.step", {
                                    index: step.index,
                                  })}
                                </span>
                                {step.status ? (
                                  <span
                                    className={`${styles.statusPill} ${statusClassName(step.status)}`}
                                  >
                                    {translation(
                                      `Chain.stepStatuses.${step.status}`,
                                    )}
                                  </span>
                                ) : null}
                                <span className={styles.chainStepText}>
                                  {step.preview || translation("Chain.noText")}
                                </span>
                                {step.fileCount ? (
                                  <span className={styles.chainStepMeta}>
                                    {translation("Chain.files", {
                                      count: step.fileCount,
                                    })}
                                  </span>
                                ) : null}
                                {step.unsupportedFile ? (
                                  <span className={styles.chainStepProblem}>
                                    {translation("ViewModal.whatsappFile", {
                                      name: step.unsupportedFile,
                                    })}
                                  </span>
                                ) : null}
                                {step.hasQuestion ? (
                                  <span className={styles.chainStepMeta}>
                                    {translation("Chain.question")}
                                  </span>
                                ) : null}
                                {step.dueAt ? (
                                  <span className={styles.chainStepMeta}>
                                    {translation("Chain.next", {
                                      date: formatDateTime(
                                        step.dueAt,
                                        item.timezone,
                                        locale,
                                      ),
                                    })}
                                  </span>
                                ) : null}
                                {step.failed ? (
                                  <span className={styles.chainStepProblem}>
                                    {translation("Chain.failed", {
                                      count: step.failed,
                                    })}
                                  </span>
                                ) : null}
                                {step.index > 1 ? (
                                  <span className={styles.chainStepMeta}>
                                    {step.delayMinutes
                                      ? translation("Chain.delay", {
                                          minutes: step.delayMinutes,
                                        })
                                      : translation("Chain.afterRead")}
                                  </span>
                                ) : null}
                                <span className={styles.chainStepMeta}>
                                  {translation("Chain.reached", {
                                    count: step.reached,
                                    total: chain.recipientCount,
                                  })}
                                </span>
                                {closed ? null : (
                                  <RowActions
                                    label={translation("Table.actions")}
                                    className={styles.chainStepActions}
                                  >
                                    {/* Mudar só o texto desta mensagem. */}
                                    <RowAction
                                      kind="edit"
                                      label={translation("Actions.edit")}
                                      onClick={() => onEditStep(item, step)}
                                      disabled={
                                        !canManage ||
                                        Boolean(stepEditBlockedReason(item, step))
                                      }
                                      title={
                                        stepEditBlockedReason(item, step) ||
                                        translation("Chain.editStep")
                                      }
                                      aria-label={translation("Chain.editStep")}
                                      {...manageLock}
                                    />
                                    {/* Tirar só esta mensagem da sequência. */}
                                    <RowAction
                                      kind="remove"
                                      danger
                                      label={translation("Actions.remove")}
                                      onClick={() => onRemoveStep(item, step)}
                                      disabled={
                                        !canManage ||
                                        Boolean(stepBlockedReason(item, step)) ||
                                        removingStepKey ===
                                          `${item.id}:${step.index}`
                                      }
                                      title={
                                        stepBlockedReason(item, step) ||
                                        translation("Chain.removeStep")
                                      }
                                      aria-label={translation("Chain.removeStep")}
                                      {...manageLock}
                                    />
                                  </RowActions>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Paginação, por baixo da tabela. */}
      {!loading && filteredItems.length > 0 ? footer : null}
    </div>
  );
}
