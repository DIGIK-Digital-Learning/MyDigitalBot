"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";

import { useAuth } from "@/app/AuthContext";
import { useAlert } from "@/app/components/Alert/AlertProvider";
import { useConfirm } from "@/app/components/Confirm/ConfirmProvider";
import useOrganization from "@/app/hooks/useOrganization";
import { ALL_PERMISSIONS } from "@/lib/auth/permissions";
import {
  deleteUserType,
  fetchUserTypes,
  saveUserType,
} from "@/lib/organizations/organizations.api";

import {
  TYPE_NAME_MAX_LENGTH,
  duplicablePermissions,
  hasAllPermissions,
  isTypeLimitReached,
  permissionsInCatalogOrder,
} from "../lib/userTypes.helpers";

/**
 * Estado dos Tipos de utilizador (#247): a lista, o tipo aberto no editor
 * (`editing`: { typeId, name, selected, readOnly }) e as ações.
 */
export default function useUserTypes() {
  const t = useTranslations("UserTypes");
  const teamT = useTranslations("Team");
  const { user } = useAuth();
  const { org } = useOrganization(user);
  const orgId = org?.id ?? null;
  const confirm = useConfirm();
  const showAlert = useAlert();

  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    if (!orgId) return;
    try {
      setData(await fetchUserTypes(orgId));
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }, [orgId]);

  useEffect(() => {
    load();
  }, [load]);

  const allowed = useMemo(() => new Set(data?.myPermissions ?? []), [data]);
  const limitReached = isTypeLimitReached(data);

  const typeLabel = (type) =>
    type.isSystem && teamT.has(`types.${type.key}`) ? teamT(`types.${type.key}`) : type.name;

  const errorText = (error) =>
    t.has(`errors.${error?.code}`) ? t(`errors.${error.code}`) : t("errors.generic");

  const permissionCount = (type) =>
    hasAllPermissions(type)
      ? t("table.all")
      : t("table.count", { count: type.permissions.length, total: ALL_PERMISSIONS.length });

  function openNew() {
    setEditing({ typeId: null, name: "", selected: new Set(), readOnly: false });
  }

  function openDuplicate(type) {
    setEditing({
      typeId: null,
      name: t("copyOf", { name: typeLabel(type) }).slice(0, TYPE_NAME_MAX_LENGTH),
      selected: duplicablePermissions(type, allowed),
      readOnly: false,
    });
  }

  function openEdit(type) {
    setEditing({
      typeId: type.id,
      name: type.name,
      selected: new Set(type.permissions),
      readOnly: false,
    });
  }

  function openView(type) {
    setEditing({
      typeId: type.id,
      name: typeLabel(type),
      selected: new Set(type.permissions),
      readOnly: true,
    });
  }

  function updateEditing(changes) {
    setEditing((current) => ({ ...current, ...changes }));
  }

  async function save(event) {
    event.preventDefault();
    if (!editing || editing.readOnly) return;
    setSaving(true);
    try {
      await saveUserType(orgId, {
        typeId: editing.typeId,
        name: editing.name,
        permissions: permissionsInCatalogOrder(editing.selected),
      });
      void showAlert({
        title: t("saved.title"),
        message: t(editing.typeId ? "saved.updated" : "saved.created", { name: editing.name.trim() }),
        tone: "success",
      });
      setEditing(null);
      await load();
    } catch (error) {
      void showAlert({ title: t("errors.title"), message: errorText(error), tone: "danger" });
    } finally {
      setSaving(false);
    }
  }

  async function remove(type) {
    const ok = await confirm({
      title: t("remove.title", { name: type.name }),
      message: t("remove.message"),
      confirmText: t("remove.confirm"),
      cancelText: t("remove.cancel"),
      tone: "danger",
    });
    if (!ok) return;

    setBusyId(type.id);
    try {
      await deleteUserType(orgId, type.id);
      if (editing?.typeId === type.id) setEditing(null);
      await load();
    } catch (error) {
      void showAlert({ title: t("errors.title"), message: errorText(error), tone: "danger" });
    } finally {
      setBusyId(null);
    }
  }

  return {
    t,
    data,
    loadError,
    load,
    allowed,
    limitReached,
    typeLabel,
    permissionCount,
    busyId,
    editor: {
      editing,
      saving,
      update: updateEditing,
      close: () => setEditing(null),
      save,
    },
    openNew,
    openDuplicate,
    openEdit,
    openView,
    remove,
  };
}
