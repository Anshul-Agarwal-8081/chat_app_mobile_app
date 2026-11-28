import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import ActionButton from '../components/ActionButton';
import FormField from '../components/FormField';
import { authErrorMessage } from '../api/errorMessage';
import { useAuth } from '../context/AuthContext';
import { useAppTheme } from '../theme';

export default function SignupScreen({ navigation }) {
  const { colors } = useAppTheme();
  const { signUp, signInWithGoogle } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSignUp() {
    setError('');
    setIsSubmitting(true);
    try {
      await signUp({ name: name.trim(), email: email.trim(), password });
    } catch (requestError) {
      setError(authErrorMessage(requestError));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleGoogleSignIn() {
    setError('');
    setIsSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (requestError) {
      setError(authErrorMessage(requestError));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Pressable onPress={() => navigation.goBack()} style={[styles.back, { backgroundColor: colors.surface, borderColor: colors.border }]}><Text style={{ color: colors.text, fontSize: 21 }}>‹</Text></Pressable>
          <View style={[styles.logo, { backgroundColor: colors.primary }]}><Text style={styles.logoMark}>C</Text></View>
          <Text style={[styles.heading, { color: colors.text }]}>Join your community</Text>
          <Text style={[styles.description, { color: colors.muted }]}>Create an account with your college email.</Text>
          <View style={styles.fields}>
            <FormField label="Full name" value={name} onChangeText={setName} placeholder="Your name" autoCapitalize="words" />
            <FormField label="College email" value={email} onChangeText={setEmail} placeholder="you@college.edu" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
            <FormField label="Password" value={password} onChangeText={setPassword} placeholder="Create a password" secureTextEntry autoCapitalize="none" autoCorrect={false} />
          </View>
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          <ActionButton label={isSubmitting ? 'Creating account…' : 'Create account'} onPress={handleSignUp} disabled={isSubmitting} />
          <Text style={[styles.preview, { color: colors.muted }]}>Your password is stored as a secure hash.</Text>
          <View style={styles.footer}>
            <Text style={{ color: colors.muted, fontSize: 13 }}>Already have an account? </Text>
            <Pressable onPress={() => navigation.navigate('Login')}><Text style={{ color: colors.primary, fontSize: 13, fontWeight: '700' }}>Sign in</Text></Pressable>
          </View>
          <Pressable disabled={isSubmitting} onPress={handleGoogleSignIn} style={[styles.google, { borderColor: colors.border, backgroundColor: colors.surface, opacity: isSubmitting ? 0.6 : 1 }]}>
            <Text style={[styles.googleText, { color: colors.text }]}>{isSubmitting ? 'Opening Google…' : 'G   Sign up with Google'}</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 }, flex: { flex: 1 },
  content: { width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: 26, paddingTop: 12, paddingBottom: 22 },
  back: { width: 42, height: 42, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
  logo: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
  logoMark: { color: '#FFFFFF', fontWeight: '800', fontSize: 25 },
  heading: { fontSize: 26, fontWeight: '800', letterSpacing: -0.4 },
  description: { fontSize: 14, marginTop: 7 }, fields: { marginTop: 26, marginBottom: 7 },
  preview: { alignSelf: 'center', fontSize: 11, marginTop: 12 },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 23 },
  google: { height: 50, borderWidth: 1, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 19 },
  googleText: { fontSize: 14, fontWeight: '700' },
  error: { color: '#B42335', backgroundColor: '#FDECEE', borderRadius: 10, padding: 11, marginBottom: 13, fontSize: 13 },
});
