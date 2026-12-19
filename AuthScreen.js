
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform
} from 'react-native';
import { supabase } from './supabaseClient';

const GREEN = '#176B4B';

const RESET_URL =
  'https://fatimapackagingltd-rgb.github.io/FPL-HSE-Reporting-App/';

export default function AuthScreen({ onLogin }) {
  const [mode, setMode] = useState('Login');
  const [passwordUpdateMessage, setPasswordUpdateMessage] = useState('');
  const [resetMessage, setResetMessage] = useState('');
  const [registerMessage, setRegisterMessage] = useState('');

  const [departments, setDepartments] = useState([]);
  const [employeeName, setEmployeeName] = useState('');
  const [pfNumber, setPfNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadDepartments();

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setPassword('');
        setConfirmPassword('');
        setMode('UpdatePassword');
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const loadDepartments = async () => {
    const { data, error } = await supabase
      .from('departments')
      .select('id, name')
      .eq('active', true)
      .order('name');

    if (error) {
      Alert.alert('Department Error', error.message);
      console.log(error);
    } else {
      setDepartments(data || []);
    }
  };

  const register = async () => {
    setRegisterMessage('');

    if (
      !employeeName.trim() ||
      !pfNumber.trim() ||
      !email.trim() ||
      !password ||
      !confirmPassword ||
      !departmentId
    ) {
      setRegisterMessage('Please complete all fields.');
      return;
    }

    if (password.length < 6) {
      setRegisterMessage('Password must be at least 6 characters.');
      return;
    }

    if (password !== confirmPassword) {
      setRegisterMessage('Passwords do not match.');
      return;
    }

    setLoading(true);

    try {
      const { error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: RESET_URL,
          data: {
            full_name: employeeName.trim(),
            pf_number: pfNumber.trim().toUpperCase(),
            department_id: departmentId
          }
        }
      });

      if (error) throw error;

      setRegisterMessage(
        'SUCCESS: Registration submitted successfully. Please check your email Inbox, Spam or Junk folder and confirm your email address. Your account will remain pending until HSE approval.'
      );

      setEmployeeName('');
      setPfNumber('');
      setEmail('');
      setPassword('');
      setConfirmPassword('');
      setDepartmentId('');

    } catch (error) {
      setRegisterMessage(
        'ERROR: ' + (error.message || 'Registration failed.')
      );
    } finally {
      setLoading(false);
    }
  };

  const login = async () => {
    if (!email.trim() || !password) {
      Alert.alert('Required', 'Enter your email and password.');
      return;
    }

    setLoading(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password
      });

      if (error) throw error;

      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select(
          'employee_name, pf_number, department_id, role, active, approval_status'
        )
        .eq('id', data.user.id)
        .maybeSingle();

      if (profileError) throw profileError;

      if (
        !profile ||
        !profile.active ||
        profile.approval_status !== 'Approved'
      ) {
        await supabase.auth.signOut();

        Alert.alert(
          'Account Pending',
          'Your account is awaiting HSE approval or has been deactivated.'
        );
        return;
      }

      onLogin(data.user, profile);

    } catch (error) {
      Alert.alert('Login Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  const forgotPassword = async () => {
    setResetMessage('');

    if (!email.trim()) {
      setResetMessage('Please enter your registered email address.');
      return;
    }

    setLoading(true);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        {
          redirectTo: RESET_URL
        }
      );

      if (error) throw error;

      setResetMessage(
        'SUCCESS: Password reset email sent. Please check your Inbox, Spam or Junk folder.'
      );

    } catch (error) {
      setResetMessage(
        'ERROR: ' + (error.message || 'Unable to send reset email.')
      );
    } finally {
      setLoading(false);
    }
  };

  const updatePassword = async () => {
    setPasswordUpdateMessage('');

    if (!password || !confirmPassword) {
      setPasswordUpdateMessage('Please enter and confirm your new password.');
      return;
    }

    if (password.length < 6) {
      setPasswordUpdateMessage('Password must be at least 6 characters.');
      return;
    }

    if (password !== confirmPassword) {
      setPasswordUpdateMessage('Passwords do not match.');
      return;
    }

    setLoading(true);

    try {
      const {
        data: { session },
        error: sessionError
      } = await supabase.auth.getSession();

      if (sessionError) throw sessionError;

      if (!session) {
        throw new Error(
          'Recovery session not found. Please request a new password reset email.'
        );
      }

      const { error } = await supabase.auth.updateUser({
        password: password
      });

      if (error) throw error;

      setPasswordUpdateMessage(
        'SUCCESS: Your password has been updated. Please log in with your new password.'
      );

      setPassword('');
      setConfirmPassword('');

    } catch (error) {
      setPasswordUpdateMessage(
        'ERROR: ' + (error.message || 'Password update failed.')
      );
    } finally {
      setLoading(false);
    }
  };

  const isRegister = mode === 'Register';
  const isForgot = mode === 'ForgotPassword';
  const isUpdate = mode === 'UpdatePassword';

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={0}
    >
      <ScrollView
        contentContainerStyle={[
          styles.container,
          { flexGrow: 1, paddingBottom: 50 }
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <Image
            source={require('./FPL_HSE_Logo.png')}
            style={styles.hseLogo}
            resizeMode="contain"
          />

          <Text style={styles.company}>
            FATIMA PACKAGING LIMITED
          </Text>

          <Text style={styles.subtitle}>
            HSE REPORTING SYSTEM
          </Text>
        </View>

        <Text style={styles.title}>
          {mode === 'Login' && 'Employee Login'}
          {isRegister && 'Employee Registration'}
          {isForgot && 'Forgot Password'}
          {isUpdate && 'Set New Password'}
        </Text>

        {isForgot && (
          <Text style={styles.instruction}>
            Enter your registered email address. We will send you a password
            reset link.
          </Text>
        )}

        {isForgot && resetMessage !== '' && (
          <Text
            style={{
              color: resetMessage.startsWith('SUCCESS') ? 'green' : 'red',
              fontWeight: 'bold',
              textAlign: 'center',
              marginVertical: 10
            }}
          >
            {resetMessage}
          </Text>
        )}

        {isUpdate && (
          <Text style={styles.instruction}>
            Enter your new password below.
          </Text>
        )}

        {isRegister && registerMessage !== '' && (
          <Text
            style={{
              color: registerMessage.startsWith('SUCCESS') ? 'green' : 'red',
              fontWeight: 'bold',
              textAlign: 'center',
              marginVertical: 10
            }}
          >
            {registerMessage}
          </Text>
        )}

        {isUpdate && passwordUpdateMessage !== '' && (
          <Text
            style={{
              color: passwordUpdateMessage.startsWith('SUCCESS') ? 'green' : 'red',
              fontWeight: 'bold',
              textAlign: 'center',
              marginVertical: 10
            }}
          >
            {passwordUpdateMessage}
          </Text>
        )}

        {isRegister && (
          <>
            <Text style={styles.label}>Employee Name</Text>
            <TextInput
              style={styles.input}
              value={employeeName}
              onChangeText={setEmployeeName}
              placeholder="Enter employee name"
            />

            <Text style={styles.label}>P Number</Text>
            <TextInput
              style={styles.input}
              value={pfNumber || 'FPL-'}
              onChangeText={text => {
                const number = text
                  .replace(/^FPL-/i, '')
                  .replace(/\D/g, '');

                setPfNumber(number ? 'FPL-' + number : '');
              }}
              placeholder="FPL-15003"
              autoCapitalize="characters"
            />
          </>
        )}

        {!isUpdate && (
          <>
            <Text style={styles.label}>Email Address</Text>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              placeholder="Enter email address"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </>
        )}

        {!isForgot && (
          <>
            <Text style={styles.label}>
              {isUpdate ? 'New Password' : 'Password'}
            </Text>

            <TextInput
              style={styles.input}
              value={password}
              onChangeText={setPassword}
              placeholder={
                isUpdate ? 'Enter new password' : 'Enter password'
              }
              secureTextEntry
            />
          </>
        )}

        {(isRegister || isUpdate) && (
          <>
            <Text style={styles.label}>Confirm Password</Text>
            <TextInput
              style={styles.input}
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder="Confirm password"
              secureTextEntry
            />
          </>
        )}

        {isRegister && (
          <>
            <Text style={styles.label}>Department</Text>

            {departments.map(item => (
              <TouchableOpacity
                key={item.id}
                style={[
                  styles.department,
                  departmentId === item.id && styles.selected
                ]}
                onPress={() => setDepartmentId(item.id)}
              >
                <Text
                  style={{
                    color: departmentId === item.id ? 'white' : GREEN
                  }}
                >
                  {item.name}
                </Text>
              </TouchableOpacity>
            ))}
          </>
        )}

        <TouchableOpacity
          style={styles.button}
          disabled={loading}
          onPress={
            mode === 'Login' ? login :
            isRegister ? register :
            isForgot ? forgotPassword :
            updatePassword
          }
        >
          <Text style={styles.buttonText}>
            {loading ? 'Please wait...' :
              mode === 'Login' ? 'Login' :
              isRegister ? 'Create Account' :
              isForgot ? 'Send Reset Link' :
              'Update Password'}
          </Text>
        </TouchableOpacity>

        {!isUpdate && mode === 'Login' && (
          <View style={styles.loginLinks}>
            <TouchableOpacity
              onPress={() => setMode('Register')}
            >
              <Text style={styles.switch}>
                Create Account
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setMode('ForgotPassword')}
            >
              <Text style={styles.forgot}>
                Forgot Password?
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {!isUpdate && mode !== 'Login' && !isForgot && (
          <TouchableOpacity onPress={() => setMode('Login')}>
            <Text style={styles.switch}>
              Already registered? Login
            </Text>
          </TouchableOpacity>
        )}

        {(isForgot || isUpdate) && (
          <TouchableOpacity
            onPress={() => {
              setPassword('');
              setConfirmPassword('');
              setMode('Login');
            }}
          >
            <Text style={styles.switch}>
              Back to Login
            </Text>
          </TouchableOpacity>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: '#F5F8F6',
    padding: 22,
    justifyContent: 'center'
  },

  header: {
    alignItems: 'center',
    marginBottom: 30
  },

  hseLogo: {
    width: '100%',
    height: 130,
    backgroundColor: '#176B4B',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10
  },

  company: {
    fontWeight: 'bold',
    fontSize: 16,
    marginTop: 12
  },

  subtitle: {
    color: '#777',
    fontSize: 12,
    marginTop: 5
  },

  title: {
    fontSize: 23,
    fontWeight: 'bold',
    color: '#173D30',
    marginBottom: 18
  },

  instruction: {
    color: '#555',
    marginBottom: 12,
    lineHeight: 21
  },

  label: {
    fontWeight: 'bold',
    marginTop: 13,
    marginBottom: 7
  },

  input: {
    backgroundColor: 'white',
    borderWidth: 1,
    borderColor: '#DCE5DF',
    borderRadius: 9,
    padding: 13
  },

  department: {
    backgroundColor: 'white',
    borderWidth: 1,
    borderColor: GREEN,
    padding: 12,
    borderRadius: 8,
    marginBottom: 7
  },

  selected: {
    backgroundColor: GREEN
  },

  button: {
    backgroundColor: GREEN,
    padding: 16,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 22
  },

  buttonText: {
    color: 'white',
    fontWeight: 'bold'
  },

  forgot: {
    color: GREEN,
    fontWeight: 'bold',
    textAlign: 'right'
  },

  switch: {
    color: GREEN,
    fontWeight: 'bold',
    marginTop: 0,
    textAlign: 'left'
  },

  loginLinks: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    marginTop: 22
  }
});
