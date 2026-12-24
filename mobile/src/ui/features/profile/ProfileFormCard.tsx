/**
 * ProfileFormCard — 模型与密钥 (plan §9.1).
 *
 * Every field is the shared `TextField`; the API key stays a secure field whose
 * plaintext never leaves Keychain (`useProfileForm` unchanged).
 */
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { StatusBanner } from '../../components/StatusBanner';
import { TextField } from '../../components/TextField';
import { SectionHeader } from '../../components/SectionHeader';
import { SegmentedControl } from '../../components/SegmentedControl';
import { typeStyle } from '../../components/typography';
import { useTheme } from '../../theme/ThemeContext';
import { MODEL_PRESETS, presetById } from '../../../profileStore';
import type { ProfileFormState } from './useProfileForm';
import { reasoningDialectForModel } from '../../../../../src/application/llm/reasoningPolicy';
import { previewLlmRequestBudget } from '../../../../../src/application/llm/requestBudgetPreview';
import { resolveDefaultCapabilitiesForModel } from '../../../../../src/application/llm/modelCapabilityDefaults';

function parsePreviewInteger(value: string): number | undefined {
  const parsed = Number(value);
  return value.trim() && Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined;
}

function formatTokens(value: number): string {
  return `${Math.round(value / 1024)}K`;
}

export function ProfileFormCard(props: {
  form: ProfileFormState;
  submitLabel: string;
  onSaved: () => void;
}): React.JSX.Element {
  const { theme } = useTheme();
  const { form } = props;
  const [advancedSettingsVisible, setAdvancedSettingsVisible] = useState(false);
  const preset = presetById(form.presetId ?? undefined);
  const inferredDefaults = resolveDefaultCapabilitiesForModel(form.model);
  const effectiveContextWindow = parsePreviewInteger(form.contextWindowTokens)
    ?? preset?.profile.capabilities.contextWindow
    ?? inferredDefaults.contextWindow;
  const effectiveMaxOutput = parsePreviewInteger(form.maxOutputTokens)
    ?? preset?.profile.capabilities.maxOutputTokens
    ?? inferredDefaults.maxOutputTokens;
  const preview = previewLlmRequestBudget({
    contextWindowTokens: effectiveContextWindow,
    maxOutputTokens: effectiveMaxOutput,
    model: form.model,
    providerDialect: form.reasoningParameterSupport === 'unsupported'
      ? 'unsupported'
      : preset?.profile.reasoningDialect ?? inferredDefaults.reasoningDialect ?? reasoningDialectForModel(form.model),
    reasoningTier: form.reasoningTier,
    requestKind: 'planner',
  });
  return (
    <Card>
      <SectionHeader
        title="模型与密钥"
        subtitle="OpenAI 兼容端点；密钥只写入系统 Keychain"
      />
      <View style={{ gap: theme.space.md }}>
        <View style={{ gap: theme.space.sm }} testID="profile-saved-list">
          {form.savedProfiles.map(saved => (
            <Button key={saved.id}
              label={`${saved.id === form.activeId ? '✓ ' : ''}${saved.name} · ${saved.model}`}
              variant="secondary"
              disabled={form.busy || form.probeBusy}
              onPress={() => form.selectSaved(saved.id)}
              testID={`profile-select-${saved.id}`} />
          ))}
          <Button label="添加 API 配置" variant="secondary" onPress={form.addProfile}
            disabled={form.busy || form.probeBusy} testID="profile-add" />
        </View>
        <TextField label="配置名称" value={form.name} onChangeText={form.setName}
          placeholder="例如：主力模型、备用 API" testID="profile-name" />
        <View style={{ gap: theme.space.sm }} testID="profile-presets">
          {MODEL_PRESETS.map(preset => {
            const selected = form.presetId === preset.id;
            return (
              <Pressable
                key={preset.id}
                onPress={() => (selected ? form.clearPreset() : form.choosePreset(preset.id))}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                testID={`preset-${preset.id}`}
                style={{
                  borderWidth: 1,
                  borderColor: selected ? theme.accent.primary : theme.border.color,
                  borderRadius: theme.radius.md,
                  padding: theme.space.md,
                }}>
                <Text style={[typeStyle(theme, theme.type.body), { color: theme.onRaised.primary }]}>
                  {`${selected ? '✓ ' : ''}${preset.label}`}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <TextField
          label="模型端点"
          value={form.endpoint}
          onChangeText={form.setEndpoint}
          placeholder="https://api.example.com/v1"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          hint="只请求你配置的端点；应用没有其他网络调用。"
          testID="profile-endpoint"
        />
        <TextField
          label="模型名称"
          value={form.model}
          onChangeText={form.setModel}
          placeholder="例如 gpt-4o-mini"
          autoCapitalize="none"
          autoCorrect={false}
          testID="profile-model"
        />
        <View style={{ gap: theme.space.sm }} testID="profile-reasoning-tier">
          <Text style={[typeStyle(theme, theme.type.label), { color: theme.onRaised.secondary }]}>
            思考强度
          </Text>
          <SegmentedControl
            options={[
              { value: 'low', label: '低' },
              { value: 'high', label: '高' },
              { value: 'max', label: '最高' },
            ]}
            value={form.reasoningTier}
            onChange={form.setReasoningTier}
            testID="profile-reasoning"
          />
          <Text style={[typeStyle(theme, theme.type.caption), { color: theme.onRaised.secondary }]}>
            思考越充分，复杂判断通常越稳定，也会消耗更多输出预算并减少本轮可用上下文。
          </Text>
          <Text style={[typeStyle(theme, theme.type.body), { color: theme.onRaised.primary }]}>
            {`预计思考预留：${preview.available ? formatTokens(preview.reasoningReserveTokens) : '无法计算精确预算'}（Planner 估算）`}
          </Text>
        </View>
        <Pressable
          onPress={() => setAdvancedSettingsVisible(value => !value)}
          accessibilityRole="button"
          accessibilityLabel={advancedSettingsVisible ? '收起高级模型设置' : '展开高级模型设置'}
          accessibilityState={{ selected: advancedSettingsVisible }}
          testID="profile-advanced-toggle"
          style={{
            minHeight: theme.touch.min,
            justifyContent: 'center',
            paddingHorizontal: theme.space.sm,
            borderColor: theme.border.color,
            borderWidth: theme.border.hairline,
            borderRadius: theme.radius.md,
          }}>
          <Text style={[typeStyle(theme, theme.type.body), { color: theme.accent.primary }]}>
            {advancedSettingsVisible ? '收起高级模型设置' : '高级模型设置'}
          </Text>
        </Pressable>
        {advancedSettingsVisible ? (
          <View style={{ gap: theme.space.md }} testID="profile-advanced-settings">
            <Text style={[typeStyle(theme, theme.type.body), { color: theme.onRaised.secondary }]}>
              {`${preset ? '预设能力' : '模型默认能力'}：上下文 ${formatTokens(preset?.profile.capabilities.contextWindow ?? inferredDefaults.contextWindow)}，最大输出 ${formatTokens(preset?.profile.capabilities.maxOutputTokens ?? inferredDefaults.maxOutputTokens)}。`}
            </Text>
              <>
                <TextField
                  label="上下文窗口（Token）"
                  value={form.contextWindowTokens}
                  onChangeText={form.setContextWindowTokens}
                  placeholder={`默认 ${inferredDefaults.contextWindow}（1M）`}
                  keyboardType="number-pad"
                  hint="默认 1M（1048576）；如当前端点限制不同可直接覆盖。"
                  testID="profile-context-window"
                />
                <TextField
                  label="最大输出 Token"
                  value={form.maxOutputTokens}
                  onChangeText={form.setMaxOutputTokens}
                  placeholder={`默认 ${inferredDefaults.maxOutputTokens}`}
                  keyboardType="number-pad"
                  hint="默认按模型族匹配（如 DeepSeek 384K / MiniMax 512K / GLM 128K）；留空自动采用默认值。"
                  testID="profile-max-output"
                />
              </>
            <View style={{ gap: theme.space.sm }}>
              <Text style={[typeStyle(theme, theme.type.label), { color: theme.onRaised.secondary }]}>
                思考参数协议
              </Text>
              <SegmentedControl
                options={[
                  { value: 'automatic', label: '自动映射' },
                  { value: 'unsupported', label: '端点不支持' },
                ]}
                value={form.reasoningParameterSupport}
                onChange={form.setReasoningParameterSupport}
                testID="profile-reasoning-protocol"
              />
              <Text style={[typeStyle(theme, theme.type.caption), { color: theme.onRaised.secondary }]}>
                选择“不支持”时，请求会在发送前失败，避免端点静默忽略思考档位。
              </Text>
            </View>
            {preview.available ? (
              <Text style={[typeStyle(theme, theme.type.body), { color: theme.onRaised.primary }]}>
                {`预算预览：上下文 ${formatTokens(preview.contextWindowTokens)} · 正文约 ${formatTokens(preview.businessOutputTokens)} · 思考预留 ${formatTokens(preview.reasoningReserveTokens)} · 安全余量 ${formatTokens(preview.safetyMarginTokens)} · 估算输入上限 ${formatTokens(preview.hardInputLimit)}（设置页估算，未计入实际回合的必需协议输入）`}
              </Text>
            ) : preview.errorCode === 'reasoning_capability_insufficient'
              || preview.errorCode === 'output_demand_infeasible'
              || preview.errorCode === 'envelope_infeasible' ? (
              <Text style={[typeStyle(theme, theme.type.caption), { color: theme.semanticText.bad }]}>
                当前模型上下文或最大输出不足以支持所选思考档位及最低正文预算。
              </Text>
            ) : preview.errorCode === 'reasoning_dialect_unsupported' ? (
              <Text style={[typeStyle(theme, theme.type.caption), { color: theme.semanticText.bad }]}>
                当前端点不支持思考档位参数，无法保证所选思考强度。
              </Text>
            ) : (
              <Text style={[typeStyle(theme, theme.type.caption), { color: theme.onRaised.secondary }]}>
                上下文或最大输出未知时，无法计算精确预算；需要精确预算的任务将提示补充能力信息。
              </Text>
            )}
          </View>
        ) : null}
        <Text style={[typeStyle(theme, theme.type.caption), { color: theme.onRaised.secondary }]}>
          切换配置会复用对应密钥。暂停或失败任务可在构建卡点“用当前 API 继续”；正在运行的构建保持原配置。
        </Text>
        <TextField
          label="API Key"
          value={form.apiKey}
          onChangeText={form.setApiKey}
          placeholder="sk-…"
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          hint="留空表示沿用已保存在 Keychain 中的密钥。"
          testID="profile-apikey"
        />
      </View>
      {form.damaged ? (
        <View style={{ marginTop: theme.space.lg, gap: theme.space.sm }} testID="profile-damaged">
          <StatusBanner
            tone="warning"
            title="保存的模型配置读不出来"
            message={form.damaged.unreadableText
              ? '已保存的模型配置无法解析。离线故事不受影响。'
              : `已保存的模型配置中有 ${form.damaged.unreadable} 条读不出来，其余 ${form.damaged.intact} 条完好。离线故事不受影响。`}
          />
          {form.recoverPending ? (
            <>
              <Text style={[typeStyle(theme, theme.type.caption), { color: theme.onRaised.secondary }]}>
                继续保存会保留完好的配置，把读不出来的原文另存备份；新连接使用全新的密钥槽，不会借用或覆盖任何旧密钥。取消则不改动任何配置。
              </Text>
              <Button
                label="保留完好配置并继续保存"
                testID="profile-recover-confirm"
                onPress={() => form.confirmRecovery(props.onSaved)}
                disabled={form.busy}
                block
              />
              <Button
                label="先不保存"
                variant="secondary"
                testID="profile-recover-cancel"
                onPress={form.cancelRecovery}
                disabled={form.busy}
                block
              />
            </>
          ) : null}
        </View>
      ) : null}
      <View style={{ marginTop: theme.space.lg, gap: theme.space.sm }}>
        <Button
          label={form.busy ? '保存中…' : props.submitLabel}
          onPress={() => form.submit(props.onSaved)}
          disabled={form.busy}
          block
        />
        <Button
          label={form.probeBusy ? '测试连接中…' : '测试连接'}
          variant="secondary"
          onPress={form.testConnection}
          disabled={form.probeBusy}
          block
          testID="profile-test-connection"
        />
      </View>
      {form.probeResult ? (
        <View style={{ marginTop: theme.space.md }} testID="profile-probe-result">
          <StatusBanner
            tone={form.probeResult.ok ? 'success' : 'error'}
            title={form.probeResult.ok ? '连接成功' : '连接失败'}
            message={[
              form.probeResult.message,
              `模型：${form.probeResult.model || '（未填写）'}`,
              `思考参数：${form.probeResult.outcome === 'reasoning_unsupported' ? '不兼容' : '已按当前档位发送'}`,
            ].join('\n')}
          />
        </View>
      ) : null}
      {form.notice ? (
        <View style={{ marginTop: theme.space.md }}>
          <StatusBanner tone="success" message={form.notice} />
        </View>
      ) : null}
      {form.error ? (
        <View style={{ marginTop: theme.space.md }}>
          <StatusBanner tone="error" title="保存失败" message={form.error} />
        </View>
      ) : null}
    </Card>
  );
}
