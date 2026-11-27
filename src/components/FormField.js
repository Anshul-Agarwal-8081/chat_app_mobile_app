import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useAppTheme } from '../theme';

export default function FormField({ label, ...inputProps }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.muted}
        selectionColor={colors.primary}
        style={[styles.input, { color: colors.text, backgroundColor: colors.input, borderColor: colors.border }]}
        {...inputProps}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 16 },
  label: { fontSize: 13, fontWeight: '700', marginBottom: 8 },
  input: { height: 52, borderWidth: 1, borderRadius: 14, paddingHorizontal: 15, fontSize: 15 },
});
