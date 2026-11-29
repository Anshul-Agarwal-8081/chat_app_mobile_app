import { useEffect, useMemo } from 'react';
import { ActivityIndicator, Platform, StatusBar, StyleSheet, Text, View } from 'react-native';
import { createNavigationContainerRef, NavigationContainer, DefaultTheme, DarkTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import LoginScreen from './src/screens/LoginScreen';
import SignupScreen from './src/screens/SignupScreen';
import HomeScreen from './src/screens/HomeScreen';
import IndividualChatScreen from './src/screens/IndividualChatScreen';
import ContactsScreen from './src/screens/ContactsScreen';
import GroupsScreen from './src/screens/GroupsScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import CreateGroupScreen from './src/screens/CreateGroupScreen';
import GroupDetailsScreen from './src/screens/GroupDetailsScreen';
import { ThemeProvider, useAppTheme } from './src/theme';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import * as Notifications from 'expo-notifications';

const Stack = createNativeStackNavigator();
const Tabs = createBottomTabNavigator();
const navigationRef = createNavigationContainerRef();

function MainTabs() {
  const { colors } = useAppTheme();
  const tabs = [
    { name: 'Chats', component: HomeScreen, icon: 'chatbubbles-outline' },
    { name: 'Contacts', component: ContactsScreen, icon: 'person-add-outline' },
    { name: 'Groups', component: GroupsScreen, icon: 'people-outline' },
    { name: 'Profile', component: ProfileScreen, icon: 'person-circle-outline' },
  ];

  return (
    <Tabs.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          height: 64,
          paddingTop: 7,
          paddingBottom: 7,
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        tabBarIcon: ({ color }) => {
          const tab = tabs.find((item) => item.name === route.name);
          return <TabIcon symbol={tab.icon} color={color} />;
        },
      })}
    >
      {tabs.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} component={tab.component} />
      ))}
    </Tabs.Navigator>
  );
}

function TabIcon({ symbol, color }) {
  return <Ionicons name={symbol} color={color} size={22} />;
}

function AppNavigator() {
  const { colors, isDark, isReady: themeReady } = useAppTheme();
  const { token, isLoading } = useAuth();
  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    const openConversation = (response) => {
      const data = response?.notification?.request?.content?.data;
      if (!token || !data?.conversationId || !navigationRef.isReady()) return;
      navigationRef.navigate('IndividualChat', { chatId: data.conversationId, name: data.title || 'Conversation', isGroup: Boolean(data.isGroup), userId: data.userId, avatarUrl: data.avatarUrl });
    };
    const subscription = Notifications.addNotificationResponseReceivedListener(openConversation);
    Notifications.getLastNotificationResponseAsync().then((response) => { if (response) openConversation(response); }).catch(() => {});
    return () => subscription.remove();
  }, [token]);
  const navigationTheme = useMemo(() => {
    const base = isDark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: colors.primary,
        background: colors.background,
        card: colors.surface,
        text: colors.text,
        border: colors.border,
      },
    };
  }, [colors, isDark]);

  if (isLoading || !themeReady) {
    return (
      <View style={[styles.loading, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.primary} />
        <Text style={{ color: colors.muted, marginTop: 12, fontSize: 13 }}>Loading ConnectX…</Text>
      </View>
    );
  }

  return (
    <NavigationContainer ref={navigationRef} key={token ? 'signed-in' : 'signed-out'} theme={navigationTheme}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.background} />
      <Stack.Navigator
        initialRouteName={token ? 'MainTabs' : 'Login'}
        screenOptions={{
          headerTintColor: colors.text,
          headerStyle: { backgroundColor: colors.surface },
          headerTitleStyle: { fontSize: 17, fontWeight: '700' },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        {token ? (
          <>
            <Stack.Screen name="MainTabs" component={MainTabs} options={{ headerShown: false }} />
            <Stack.Screen
              name="IndividualChat"
              component={IndividualChatScreen}
              options={({ route }) => ({ title: route.params?.name || 'Chat' })}
            />
            <Stack.Screen name="Settings" component={SettingsScreen} options={{ title: 'Settings' }} />
            <Stack.Screen name="CreateGroup" component={CreateGroupScreen} options={({ route }) => ({ title: route.params?.conversationId ? 'Add members' : 'Create group' })} />
            <Stack.Screen name="GroupDetails" component={GroupDetailsScreen} options={{ title: 'Group info' }} />
          </>
        ) : (
          <>
            <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
            <Stack.Screen name="Signup" component={SignupScreen} options={{ headerShown: false }} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <SafeAreaProvider>
          <AppNavigator />
        </SafeAreaProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
