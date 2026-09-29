import React from "react";
import { Modal, View, Text, Pressable, StyleSheet } from "react-native";
import Feather from "@react-native-vector-icons/feather";
import { colors, fontFamily, spacing } from "@/src/theme";

type Props = {
  visible: boolean;
  onDismiss: () => void;
  onPick: (fmt: "html" | "pdf") => void;
};

export function DownloadPicker({ visible, onDismiss, onPick }: Props) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onDismiss}
    >
      <Pressable style={styles.backdrop} onPress={onDismiss} testID="dl-backdrop">
        <Pressable style={styles.sheet} onPress={() => {}}>
          <Text style={styles.title}>&gt; EXPORT_TRANSCRIPT</Text>
          <Text style={styles.subtitle}>
            Pick a format. Includes messages and any generated images.
          </Text>

          <Pressable
            testID="dl-html"
            style={styles.option}
            onPress={() => {
              onDismiss();
              onPick("html");
            }}
          >
            <Feather name="code" size={20} color={colors.brandPrimary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.optionTitle}>HTML — Matrix themed</Text>
              <Text style={styles.optionSub}>
                Interactive terminal look, opens in any browser
              </Text>
            </View>
            <Feather name="chevron-right" size={16} color={colors.brandPrimary} />
          </Pressable>

          <Pressable
            testID="dl-pdf"
            style={[styles.option, { borderColor: colors.brandSecondary }]}
            onPress={() => {
              onDismiss();
              onPick("pdf");
            }}
          >
            <Feather name="file-text" size={20} color={colors.brandSecondary} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.optionTitle, { color: colors.brandSecondary }]}>
                PDF — Archive quality
              </Text>
              <Text style={styles.optionSub}>
                Fixed-layout document for storage and print
              </Text>
            </View>
            <Feather name="chevron-right" size={16} color={colors.brandSecondary} />
          </Pressable>

          <Pressable testID="dl-cancel" onPress={onDismiss} style={styles.cancelBtn}>
            <Text style={styles.cancelText}>CANCEL</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.85)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopWidth: 2,
    borderColor: colors.brandPrimary,
    padding: spacing.lg,
    gap: spacing.md,
  },
  title: {
    color: colors.brandPrimary,
    fontFamily: fontFamily.mono,
    fontSize: 14,
    letterSpacing: 1,
  },
  subtitle: {
    color: colors.onSurfaceSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 11,
    lineHeight: 15,
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.brandPrimary,
    padding: spacing.md,
    backgroundColor: colors.surfaceSecondary,
  },
  optionTitle: {
    color: colors.brandPrimary,
    fontFamily: fontFamily.mono,
    fontSize: 13,
    letterSpacing: 1,
  },
  optionSub: {
    color: colors.onSurfaceSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 10,
    marginTop: 2,
  },
  cancelBtn: {
    padding: spacing.md,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.border,
  },
  cancelText: {
    color: colors.muted,
    fontFamily: fontFamily.mono,
    fontSize: 11,
    letterSpacing: 2,
  },
});
