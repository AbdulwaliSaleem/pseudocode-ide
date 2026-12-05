/**
 * A password box with an eye button to show or hide what was typed. Use it for every password field
 * (sign-in, sign-up). Takes the same props as TextInput; `secureTextEntry` is handled here.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { useTheme } from '@/state/SettingsProvider';

export function PasswordInput({ style, ...props }: Omit<TextInputProps, 'secureTextEntry'>) {
  const c = useTheme();
  const [shown, setShown] = useState(false);
  return (
    <View style={styles.wrap}>
      <TextInput {...props} secureTextEntry={!shown} autoCapitalize="none" autoCorrect={false} style={[style, styles.input]} />
      <Pressable
        onPress={() => setShown((s) => !s)}
        style={styles.eye}
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel={shown ? 'Hide password' : 'Show password'}>
        <Ionicons name={shown ? 'eye-off-outline' : 'eye-outline'} size={22} color={c.text2} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { justifyContent: 'center' },
  input: { paddingRight: 52 },
  eye: { position: 'absolute', right: 2, width: 48, height: 44, alignItems: 'center', justifyContent: 'center' },
});
