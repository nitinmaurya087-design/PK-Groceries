import { Tabs } from 'expo-router';
export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: '#fff' },
        headerTintColor: '#163f2b',
        tabBarActiveTintColor: '#17683c',
        tabBarStyle: { borderTopColor: '#e6ebe3' },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: 'PK Groceries', tabBarLabel: 'Home', headerShown: false }}
      />
      <Tabs.Screen name="categories" options={{ title: 'Aisles' }} />
      <Tabs.Screen name="cart" options={{ title: 'Cart' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
    </Tabs>
  );
}
