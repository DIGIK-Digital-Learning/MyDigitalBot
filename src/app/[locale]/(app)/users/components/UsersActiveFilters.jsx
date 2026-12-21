import { X } from "lucide-react";

import styles from "../users.module.css";

/* Chips dos filtros ativos, cada um tira-se com um clique, e «Limpar filtros». */
export default function UsersActiveFilters({ translation, tags, assistants, filters }) {
  if (filters.activeFilterCount === 0) return null;

  return (
    <div className={styles.activeFilters}>
      {filters.selectedTagIds.map((id) => {
        const t = tags.find((x) => x.id === id);
        if (!t) return null;
        return (
          <button
            key={`t${id}`}
            className={styles.filterChip}
            onClick={() => filters.removeTag(id)}
            title={translation("Users.filters.remove")}
          >
            {t.name} ×
          </button>
        );
      })}
      {filters.selectedAssistantIds.map((id) => {
        const a = assistants.find((x) => x.id === id);
        if (!a) return null;
        return (
          <button
            key={`a${id}`}
            className={styles.filterChip}
            onClick={() => filters.removeAssistant(id)}
            title={translation("Users.filters.remove")}
          >
            {a.name} ×
          </button>
        );
      })}
      <button
        type="button"
        className={styles.filterClearAll}
        onClick={filters.clearFilters}
      >
        <X size={14} aria-hidden />
        {translation("Common.clearAll")}
      </button>
    </div>
  );
}
