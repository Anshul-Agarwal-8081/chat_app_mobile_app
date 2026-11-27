import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import ActionButton from '../components/ActionButton';
import FormField from '../components/FormField';
import { useAppTheme } from '../theme';

export default function LoginScreen({ navigation }) {
  const { colors } = useAppTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={[styles.logo, { backgroundColor: colors.primary }]}><Text style={styles.logoMark}>C</Text></View>
          <Text style={[styles.brand, { color: colors.text }]}>ConnectX</Text>
          <Text style={[styles.tagline, { color: colors.muted }]}>Your campus, closer.</Text>
          <View style={styles.headingBlock}>
            <Text style={[styles.heading, { color: colors.text }]}>Welcome back</Text>
            <Text style={[styles.description, { color: colors.muted }]}>Sign in to pick up where you left off.</Text>
          </View>
          <FormField label="Email address" value={email} onChangeText={setEmail} placeholder="you@college.edu" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
          <FormField label="Password" value={password} onChangeText={setPassword} placeholder="Enter your password" secureTextEntry />
          <Pressable onPress={() => Alert.alert('Password help', 'Password recovery will be available when authentication is added.')} style={styles.forgot}>
            <Text style={{ color: colors.primary, fontSize: 13, fontWeight: '700' }}>Forgot password?</Text>
          </Pressable>
          <ActionButton label="Continue to preview" onPress={() => navigation.replace('MainTabs')} style={styles.primaryButton} />
          <View style={styles.orRow}><View style={[styles.line, { backgroundColor: colors.border }]} /><Text style={[styles.orText, { color: colors.muted }]}>or</Text><View style={[styles.line, { backgroundColor: colors.border }]} /></View>
          <ActionButton label="Continue with Google" variant="secondary" onPress={() => Alert.alert('Google sign-in', 'Google sign-in will be connected in a later milestone.')} />
          <View style={styles.footer}>
            <Text style={{ color: colors.muted, fontSize: 13 }}>New to ConnectX? </Text>
            <Pressable onPress={() => navigation.navigate('Signup')}><Text style={{ color: colors.primary, fontSize: 13, fontWeight: '700' }}>Create account</Text></Pressable>
          </View>
          <Text style={[styles.preview, { color: colors.muted }]}>Preview only · No account is created</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 }, flex: { flex: 1 },
  content: { width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: 26, paddingTop: 22, paddingBottom: 18 },
  logo: { width: 52, height: 52, borderRadius: 17, alignItems: 'center', justifyContent: 'center', marginBottom: 11 },
  logoMark: { color: '#FFFFFF', fontWeight: '800', fontSize: 28 },
  brand: { fontSize: 21, fontWeight: '800' }, tagline: { fontSize: 13, marginTop: 3 },
  headingBlock: { marginTop: 32, marginBottom: 22 }, heading: { fontSize: 27, fontWeight: '800', letterSpacing: -0.5 },
  description: { fontSize: 14, marginTop: 7 },
  forgot: { alignSelf: 'flex-end', marginTop: -5, marginBottom: 17 },
  primaryButton: { marginTop: 1 },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: 13, marginVertical: 18 },
  line: { flex: 1, height: StyleSheet.hairlineWidth }, orText: { fontSize: 12 },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 24 },
  preview: { alignSelf: 'center', fontSize: 11, marginTop: 20 },
});
