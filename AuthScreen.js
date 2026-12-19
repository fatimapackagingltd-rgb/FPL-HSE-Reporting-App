
import React, { useState, useEffect } from 'react';
import {
View, Text, TextInput, TouchableOpacity,
StyleSheet, ScrollView, Alert, Image
} from 'react-native';
import { supabase } from './supabaseClient';

const GREEN = '#176B4B';

export default function AuthScreen({ onLogin }) {
  const [mode, setMode] = useState('Login');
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
    console.log('Departments loaded:', data);
    setDepartments(data || []);
  }
};

  const register = async () => {
    if (
      !employeeName.trim() ||
      !pfNumber.trim() ||
      !email.trim() ||
      !password ||
      !confirmPassword ||
      !departmentId
    ) {
      Alert.alert('Required', 'Please complete all fields.');
      return;
    }

    if (password.length < 6) {
      Alert.alert('Password', 'Password must be at least 6 characters.');
      return;
    }

    if (password !== confirmPassword) {
      Alert.alert('Password', 'Passwords do not match.');
      return;
    }

    setLoading(true);

    try {
     

      const { error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
       options: {
  emailRedirectTo: 'https://fatimapackagingltd-rgb.github.io/FPL-HSE-Reporting-App/',
  data: {
    full_name: employeeName.trim(),
    pf_number: pfNumber.trim().toUpperCase(),
    department_id: departmentId
  }
}
      });

      if (error) throw error;

      Alert.alert(
        'Registration Submitted',
        'Please check your email and confirm your account. Your FPL account will remain pending until HSE approval.',
        [{ text: 'OK', onPress: () => setMode('Login') }]
      );

      setEmployeeName('');
      setPfNumber('');
      setEmail('');
      setPassword('');
      setConfirmPassword('');
      setDepartmentId('');

    } catch (error) {
      Alert.alert('Registration Error', error.message);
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
        .select('employee_name, pf_number, department_id, role, active, approval_status')
        .eq('id', data.user.id)
        .maybeSingle();

      if (profileError) throw profileError;

      if (!profile || !profile.active ||
          profile.approval_status !== 'Approved') {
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

  return (
    <ScrollView contentContainerStyle={styles.container}>
<View style={styles.header}>
  <Image
    source={require('./FPL_HSE_Logo.png')}
    style={styles.hseLogo}
    resizeMode="contain"
  />

  <Text style={styles.company}>FATIMA PACKAGING LIMITED</Text>
  <Text style={styles.subtitle}>HSE REPORTING SYSTEM</Text>
</View>

      <Text style={styles.title}>
        {mode === 'Login' ? 'Employee Login' : 'Employee Registration'}
      </Text>

      {mode === 'Register' && (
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

      <Text style={styles.label}>Email Address</Text>
      <TextInput
        style={styles.input}
        value={email}
        onChangeText={setEmail}
        placeholder="Enter email address"
        keyboardType="email-address"
        autoCapitalize="none"
      />

      <Text style={styles.label}>Password</Text>
      <TextInput
        style={styles.input}
        value={password}
        onChangeText={setPassword}
        placeholder="Enter password"
        secureTextEntry
      />

      {mode === 'Register' && (
        <>
          <Text style={styles.label}>Confirm Password</Text>
          <TextInput
            style={styles.input}
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            placeholder="Confirm password"
            secureTextEntry
          />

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
              <Text style={{
                color: departmentId === item.id ? 'white' : GREEN
              }}>
                {item.name}
              </Text>
            </TouchableOpacity>
          ))}
        </>
      )}

      <TouchableOpacity
        style={styles.button}
        disabled={loading}
        onPress={mode === 'Login' ? login : register}
      >
        <Text style={styles.buttonText}>
          {loading ? 'Please wait...' :
            mode === 'Login' ? 'Login' : 'Create Account'}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        onPress={() => setMode(mode === 'Login' ? 'Register' : 'Login')}
      >
        <Text style={styles.switch}>
          {mode === 'Login'
            ? 'New employee? Create Account'
            : 'Already registered? Login'}
        </Text>
      </TouchableOpacity>
    </ScrollView>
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
  switch: {
    textAlign: 'center',
    color: GREEN,
    fontWeight: 'bold',
    marginTop: 22
  }
});
