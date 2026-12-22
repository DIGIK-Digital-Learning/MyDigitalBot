import { BROADCAST_MEDIA_ACCEPT } from "@/lib/uploads/broadcastMedia";

import MediaPickerModal from "./MediaPickerModal";

/*
 * Os seletores de ficheiros escondidos (anexos e miniatura dos vídeos) e a
 * janela «Da multimédia» do menu "+".
 */
export default function BroadcastAttachmentInputs({
  attachments,
  orgId,
  composerFiles,
  translation,
}) {
  return (
    <>
      <input
        ref={attachments.fileInputRef}
        type="file"
        accept={BROADCAST_MEDIA_ACCEPT.image}
        multiple
        hidden
        data-testid="file-input"
        onChange={attachments.handlePickFiles}
      />

      {attachments.mediaPickerKind ? (
        <MediaPickerModal
          kind={attachments.mediaPickerKind}
          orgId={orgId}
          attachedUrls={composerFiles.map((f) => f.url)}
          onAdd={attachments.addFromMediaPicker}
          onClose={() => attachments.setMediaPickerKind(null)}
          translation={translation}
        />
      ) : null}

      <input
        ref={attachments.thumbInputRef}
        type="file"
        accept={BROADCAST_MEDIA_ACCEPT.image}
        hidden
        onChange={attachments.handlePickThumbnail}
      />
    </>
  );
}
