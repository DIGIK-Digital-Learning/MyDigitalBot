"use client";

import { useMemo } from "react";
import { useLocale, useTranslations } from "next-intl";

import useActivityLog from "../hooks/useActivityLog";
import { buildAreaOptions } from "../lib/activity.helpers";
import styles from "../settings.module.css";
import ActivityFilters from "./ActivityFilters";
import ActivityPagination from "./ActivityPagination";
import ActivityTable from "./ActivityTable";

/**
 * Secção do histórico de atividade: filtros, tabela e paginação.
 *
 * Recebe a organização já resolvida pela página.
 */
export default function ActivityLog({ orgId }) {
  const translation = useTranslations("ActivityLog");
  const locale = useLocale();
  const log = useActivityLog(orgId);

  const areaOptions = useMemo(
    () => buildAreaOptions(translation),
    [translation],
  );

  return (
    <div className={styles.activity}>
      <ActivityFilters
        translation={translation}
        area={log.area}
        areaOptions={areaOptions}
        onAreaChange={log.changeArea}
        from={log.from}
        to={log.to}
        onFromChange={log.changeFrom}
        onToChange={log.changeTo}
        onClear={log.clearFilters}
      />

      {log.loadFailed ? (
        <div className={styles.errorBox} role="alert">
          {translation("Errors.load")}
        </div>
      ) : null}

      <div className={styles.tableCard}>
        <ActivityTable
          translation={translation}
          locale={locale}
          items={log.items}
          loading={log.loading}
          hasFilters={log.hasFilters}
        />

        <ActivityPagination
          translation={translation}
          page={log.page}
          pages={log.pages}
          total={log.total}
          loading={log.loading}
          onPrev={log.previousPage}
          onNext={log.nextPage}
        />
      </div>
    </div>
  );
}
