import { useEffect, useState } from 'react';
import { Save, Sparkles, Trash2 } from 'lucide-react';
import { Badge, Button, Modal, NoticeBanner } from '@/shared/components/ui';
import type { Template, TemplatePayload } from '@/shared/types';
import { TemplateFormFields } from './TemplateFormFields';
import {
  createEmptyTemplatePayload,
  sanitizeTemplatePayload,
  templateToPayload,
  validateTemplatePayload,
} from './utils';

interface TemplateEditorModalProps {
  open: boolean;
  initialTemplate: Template | null;
  submitting: boolean;
  deleting: boolean;
  onClose: () => void;
  onSave: (payload: TemplatePayload, existingId: number | null) => Promise<void>;
  onDelete?: (template: Template) => Promise<void>;
}

export function TemplateEditorModal({
  open,
  initialTemplate,
  submitting,
  deleting,
  onClose,
  onSave,
  onDelete,
}: TemplateEditorModalProps) {
  const [formState, setFormState] = useState<TemplatePayload>(() => createEmptyTemplatePayload());
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    if (initialTemplate) {
      setFormState(templateToPayload(initialTemplate));
    } else {
      setFormState(createEmptyTemplatePayload('quick_comment'));
    }
  }, [open, initialTemplate]);

  const handleSubmit = async () => {
    setErrorMsg(null);
    const validationErr = validateTemplatePayload(formState);
    if (validationErr) {
      setErrorMsg(validationErr);
      return;
    }

    try {
      const cleaned = sanitizeTemplatePayload(formState);
      await onSave(cleaned, initialTemplate ? initialTemplate.id : null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '保存模板失败，请稍后重试');
    }
  };

  const handleDeleteClick = async () => {
    if (!initialTemplate || !onDelete) return;
    const confirmed = window.confirm(
      `确认永久删除模板「${initialTemplate.name}」吗？建议如仅暂不使用，可改为「停用」以保留复盘记录。`,
    );
    if (!confirmed) return;
    try {
      await onDelete(initialTemplate);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '删除模板失败');
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="2xl"
      title={initialTemplate ? `编辑模板 · ${initialTemplate.name}` : '手动新建模板'}
      description="配置模板的结构骨架（标题公式、开头钩子、2–4 个论点位、案例位规则、结尾动作）与本 IP 风格约束。"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div>
            {initialTemplate && onDelete ? (
              <Button
                variant="danger"
                size="sm"
                icon={<Trash2 className="h-4 w-4" />}
                loading={deleting}
                disabled={submitting}
                onClick={() => void handleDeleteClick()}
              >
                删除模板
              </Button>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={onClose} disabled={submitting || deleting}>
              取消
            </Button>
            <Button
              variant="primary"
              icon={<Save className="h-4 w-4" />}
              loading={submitting}
              disabled={deleting}
              onClick={() => void handleSubmit()}
            >
              {initialTemplate ? '保存模板修改' : '保存模板'}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {errorMsg ? (
          <NoticeBanner variant="error" onDismiss={() => setErrorMsg(null)}>
            {errorMsg}
          </NoticeBanner>
        ) : null}

        {initialTemplate?.extraction_rationale ? (
          <div className="rounded-[16px] border border-[#d1d1cd] bg-[#f4f1ea] p-4">
            <div className="mb-1 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#72706b]" />
              <span className="text-[12px] font-medium text-[#27251e]">
                AI 拆解依据（提炼留档）
              </span>
              {initialTemplate.source_article_id ? (
                <Badge variant="slate">源自回流稿件 #{initialTemplate.source_article_id}</Badge>
              ) : null}
            </div>
            <p className="text-[12px] leading-[1.55] text-[#72706b]">
              {initialTemplate.extraction_rationale}
            </p>
          </div>
        ) : null}

        <TemplateFormFields
          value={formState}
          onChange={setFormState}
          showStatusField
          showCalibrationHint={false}
        />
      </div>
    </Modal>
  );
}
