import { SafeAreaProvider } from 'react-native-safe-area-context';
import { supabase } from './supabaseClient';
import AuthScreen from './AuthScreen';
import React, { useState, useEffect } from 'react';

import {
  View, Text, TextInput, ScrollView,
  TouchableOpacity, StyleSheet,
  Image, Alert, KeyboardAvoidingView, Platform
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';

import * as ImagePicker from 'expo-image-picker';
import { decode } from 'base64-arraybuffer';

const GREEN = '#176B4B';

// Components moved outside App to prevent remounting
// after every state update and keystroke.

const Button = ({ title, onPress }) => (
  <TouchableOpacity style={styles.button} onPress={onPress}>
    <Text style={styles.buttonText}>{title}</Text>
  </TouchableOpacity>
);

const Field = ({
  label, value, onChangeText, placeholder, multiline
}) => (
  <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <TextInput
      style={[
        styles.input,
        multiline && {
          height: 100,
          textAlignVertical: 'top'
        }
      ]}
      value={value}
      onChangeText={onChangeText}
      editable={!!onChangeText}
      placeholder={placeholder}
      multiline={multiline}
    />
  </View>
);

const Options = ({ label, values, selected, onSelect }) => {
  const sortedValues = [
    ...values.filter(v => v !== 'Any Other'),
    ...values.filter(v => v === 'Any Other')
  ];

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.options}>
        {sortedValues.map(v => (
          <TouchableOpacity
            key={v}
            onPress={() => onSelect(v)}
            style={[
              styles.option,
              selected === v && styles.selected
            ]}
          >
            <Text style={{
              color: selected === v ? 'white' : GREEN
            }}>
              {v}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
};

function MainApp() {
  const [page, setPage] = useState('Home');
  const [observedEmployeeName, setObservedEmployeeName] = useState('');
  const [observedEmployeePF, setObservedEmployeePF] = useState('');
  const [type, setType] = useState('');
  const [observationImage, setObservationImage] = useState(null);
  const [observationPhotos, setObservationPhotos] = useState({});
  const [currentUser, setCurrentUser] = useState(null);
  const [employeeProfile, setEmployeeProfile] = useState(null);
  const [isHSEAdmin, setIsHSEAdmin] = useState(false);
  const [reports, setReports] = useState([]);
  const [hseObservations, setHseObservations] = useState([]);
  const [selectedTopMonth, setSelectedTopMonth] = useState('All');
  const [reviewComments, setReviewComments] = useState({});
  const [closureEvidence, setClosureEvidence] = useState({});
  const [employeeProfiles, setEmployeeProfiles] = useState([]);
  const [loadingEmployees, setLoadingEmployees] = useState(false);
  const [loadingHSEData, setLoadingHSEData] = useState(false);

  
const pickObservationImage = async () => {
  const permission =
    await ImagePicker.requestMediaLibraryPermissionsAsync();

  if (!permission.granted) {
    Alert.alert(
      'Permission Required',
      'Please allow photo access to attach an observation picture.'
    );
    return;
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: false,
    quality: 0.7,
    base64: true,
  });

  if (!result.canceled) {
    setObservationImage(result.assets[0]);
  }
};


  const viewObservationPhoto = async (observationId) => {
    const extensions = ['jpg', 'png', 'webp'];

    for (const extension of extensions) {
      const { data, error } = await supabase
        .storage
        .from('ua-uc-evidence')
        .createSignedUrl(
          `${observationId}/observation.${extension}`,
          3600
        );

      if (!error && data?.signedUrl) {
        setObservationPhotos(prev => ({
          ...prev,
          [observationId]: data.signedUrl
        }));
        return;
      }
    }

    alert('No observation photo found for this report.');
  };

  const checkHSEAdmin = async () => {
    const { data, error } = await supabase.rpc('is_hse_admin');

    if (error) {
      console.log('HSE Admin check error:', error.message);
      setIsHSEAdmin(false);
      return;
    }

    setIsHSEAdmin(data === true);
  };

  const loadMyReports = async () => {
    const { data: authData, error: authError } =
      await supabase.auth.getUser();

    if (authError || !authData.user) {
      alert('Unable to identify the logged-in employee.');
      return;
    }

    const { data, error } = await supabase
      .from('observations')
      .select('*')
      .eq('reporter_id', authData.user.id)
      .order('created_at', { ascending: false });

    if (error) {
      alert('Unable to load reports: ' + error.message);
      return;
    }

    setReports(data || []);
  };

  const loadHSEObservations = async () => {
    setLoadingHSEData(true);

    const { data, error } = await supabase
      .from('observations')
      .select(`
        id,
        report_no,
        observed_at,
        employee_name,
        pf_number,
        area,
        observed_details,
        other_category,
        other_root_cause,
        corrective_actions,
        expected_improvements,
        review_comments,
        closure_evidence,
        closed_by,
        closed_at,
        status,
        reporter_id,
        department_id,
        observation_type_id,
        category_id,
        root_cause_id,
        employee_department_id,
        profiles:reporter_id (
          employee_name,
          pf_number
        ),
        departments:department_id (
          name
        ),
        locations:location_id (
          name
        ),
        observation_types:observation_type_id (
          name
        ),
        observation_categories:category_id (
          name
        ),
        root_causes:root_cause_id (
          name
        ),
        employee_departments:employee_department_id (
          name
        )
      `)
      .order('created_at', { ascending: false });

    if (error) {
      console.log('HSE observations error:', error.message);
      alert('Unable to load observations: ' + error.message);
      setLoadingHSEData(false);
      return;
    }

    setHseObservations(data || []);
    setLoadingHSEData(false);
  };

  const loadEmployeeProfiles = async () => {
    setLoadingEmployees(true);

    const { data, error } = await supabase
      .from('profiles')
      .select(`
        id,
        employee_name,
        pf_number,
        role,
        active,
        approval_status,
        departments:department_id (
          name
        )
      `)
      .order('employee_name', { ascending: true });

    if (error) {
      alert('Unable to load employee profiles: ' + error.message);
      setLoadingEmployees(false);
      return;
    }

    setEmployeeProfiles(data || []);
    setLoadingEmployees(false);
  };

  useEffect(() => {
    const channel = supabase
      .channel('employee-profile-approvals')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'profiles'
        },
        () => {
          loadEmployeeProfiles();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const updateEmployeeAccount = async (employeeId, updates) => {
    const { error } = await supabase
      .from('profiles')
      .update(updates)
      .eq('id', employeeId);

    if (error) {
      alert('Unable to update employee account: ' + error.message);
      return;
    }

    alert('Employee account updated successfully.');
    loadEmployeeProfiles();
  };

  const updateObservationStatus = async (observationId, newStatus) => {
    const { error } = await supabase
      .from('observations')
      .update({
        status: newStatus,
        reviewed_by: currentUser.id,
        reviewed_at: new Date().toISOString()
      })
      .eq('id', observationId);

    if (error) {
      alert('Unable to update report status: ' + error.message);
      return;
    }

    alert('Report status updated successfully.');
    loadHSEObservations();
  };

  const saveReviewComment = async (observationId) => {
    const comment = reviewComments[observationId] || '';

    if (!comment.trim()) {
      alert('Please enter a review comment.');
      return;
    }

    const { error } = await supabase
      .from('observations')
      .update({
        review_comments: comment,
        reviewed_by: currentUser.id,
        reviewed_at: new Date().toISOString()
      })
      .eq('id', observationId);

    if (error) {
      alert('Unable to save review comment: ' + error.message);
      return;
    }

    alert('HSE review comment saved successfully.');
    loadHSEObservations();
  };

  const closeObservation = async (observationId) => {
    const evidence = closureEvidence[observationId] || '';

    if (!evidence.trim()) {
      alert('Please enter closure evidence before closing the report.');
      return;
    }

    const { error } = await supabase
      .from('observations')
      .update({
        closure_evidence: evidence,
        closed_by: currentUser.id,
        closed_at: new Date().toISOString(),
        status: 'Closed',
        reviewed_by: currentUser.id,
        reviewed_at: new Date().toISOString()
      })
      .eq('id', observationId);

    if (error) {
      alert('Unable to close report: ' + error.message);
      return;
    }

    alert('Corrective action closed successfully.');
    loadHSEObservations();
  };

  useEffect(() => {
    if (page === 'Reports') {
      loadMyReports();
    }

    if (page === 'HSEDashboard' && isHSEAdmin) {
      loadHSEObservations();
      loadEmployeeProfiles();
    }
  }, [page, isHSEAdmin]);

  const [dbDepartments, setDbDepartments] = useState([]);
  const [dbLocations, setDbLocations] = useState([]);
  const [dbCategories, setDbCategories] = useState([]);
  const [dbObservationTypes, setDbObservationTypes] = useState([]);
  const [dbRootCauses, setDbRootCauses] = useState([]);
  const [loadingOptions, setLoadingOptions] = useState(true);

  useEffect(() => {
    loadDropdownData();
  }, []);

  const loadDropdownData = async () => {
    setLoadingOptions(true);

    const [
      departments,
      locations,
      categories,
      observationTypes,
      rootCauses
    ] = await Promise.all([
      supabase.from('departments').select('id, name').eq('active', true).order('name'),
      supabase.from('locations').select('id, name').eq('active', true).order('name'),
      supabase.from('observation_categories').select('id, name').eq('active', true).order('name'),
      supabase.from('observation_types').select('id, name').order('name'),
      supabase.from('root_causes').select('id, name').order('name')
    ]);

    if (departments.data) setDbDepartments(departments.data);
    if (locations.data) setDbLocations(locations.data);
    if (categories.data) setDbCategories(categories.data);
    if (observationTypes.data) setDbObservationTypes(observationTypes.data);
    if (rootCauses.data) setDbRootCauses(rootCauses.data);

    setLoadingOptions(false);
  };

  const [details, setDetails] = useState('');
  const [correctiveActions, setCorrectiveActions] = useState('');
  const [area, setArea] = useState('');
  const [selectedObservationDepartment, setSelectedObservationDepartment] = useState('');
  const [selectedLocation, setSelectedLocation] = useState('');
  const [selectedType, setSelectedType] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedRootCause, setSelectedRootCause] = useState('');
  const [otherCategory, setOtherCategory] = useState('');
  const [otherRootCause, setOtherRootCause] = useState('');

  const submit = async () => {
    try {
      const missingFields = [];

      if (!employeeProfile?.department_id)
        missingFields.push('Employee Department');
      if (!selectedObservationDepartment)
        missingFields.push('Observation Department');
      if (!selectedLocation)
        missingFields.push('Location');
      if (!selectedType)
        missingFields.push('Observation Type');
      if (!selectedCategory)
        missingFields.push('Category');
      if (!selectedRootCause)
        missingFields.push('Root Cause');
      if (!area.trim())
        missingFields.push('Specific Area / Machine');
      if (!details.trim())
        missingFields.push('Observation Details');
      if (!observedEmployeeName.trim())
        missingFields.push('Observed Employee Name');

      if (
        dbCategories.find(c => c.id === selectedCategory)?.name === 'Any Other' &&
        !otherCategory.trim()
      ) {
        missingFields.push('Specify Other Category');
      }

      if (
        dbRootCauses.find(r => r.id === selectedRootCause)?.name === 'Any Other' &&
        !otherRootCause.trim()
      ) {
        missingFields.push('Specify Other Root Cause');
      }

      if (missingFields.length > 0) {
        alert('Please complete: ' + missingFields.join(', '));
        return;
      }

      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError || !authData?.user) {
        alert('Unable to identify logged-in employee. Please login again.');
        return;
      }

      const payload = {
        reporter_id: authData.user.id,
        employee_name: employeeProfile.employee_name,
        pf_number: employeeProfile.pf_number,
        employee_department_id: employeeProfile.department_id,

        observed_employee_name: observedEmployeeName.trim(),
        observed_employee_pf_number: observedEmployeePF.trim(),

        department_id: selectedObservationDepartment,
        location_id: selectedLocation,
        observation_type_id: selectedType,
        category_id: selectedCategory,
        root_cause_id: selectedRootCause,

        other_category: otherCategory.trim(),
        other_root_cause: otherRootCause.trim(),

        area: area.trim(),
        observed_details: details.trim(),
        corrective_actions: correctiveActions.trim(),
        status: 'Submitted'
      };

      const { data, error } = await supabase
        .from('observations')
        .insert(payload)
        .select()
        .single();

      if (error) {
        alert('Report submission failed: ' + error.message);
        return;
      }

      let photoUploadError = null;

      if (observationImage) {
        try {
          if (!observationImage.base64) {
            throw new Error('Photo data is missing. Please select the photo again.');
          }

          const mimeType = observationImage.mimeType || 'image/jpeg';

          const extension =
            mimeType === 'image/png' ? 'png' :
            mimeType === 'image/webp' ? 'webp' : 'jpg';

          const filePath = `${data.id}/observation.${extension}`;

          const { error: uploadError } = await supabase
            .storage
            .from('ua-uc-evidence')
            .upload(
              filePath,
              decode(observationImage.base64),
              {
                contentType: mimeType,
                upsert: false
              }
            );

          if (uploadError) {
            photoUploadError = uploadError.message;
          }
        } catch (uploadError) {
          photoUploadError = uploadError.message;
        }
      }

      setReports(prev => [data, ...prev]);

      setDetails('');
      setCorrectiveActions('');
      setArea('');
      setObservationImage(null);
      setObservedEmployeeName('');
      setObservedEmployeePF('');
      setSelectedObservationDepartment('');
      setSelectedLocation('');
      setSelectedType('');
      setSelectedCategory('');
      setSelectedRootCause('');
      setOtherCategory('');
      setOtherRootCause('');

      if (photoUploadError) {
        alert(
          'Observation submitted successfully. Report No: ' +
          data.report_no +
          '\n\nHowever, photo upload failed: ' +
          photoUploadError
        );
      } else {
        alert(
          'Observation submitted successfully. Report No: ' +
          data.report_no
        );
      }

      setPage('Reports');

    } catch (error) {
      alert('Submission error: ' + error.message);
    }
  };

  if (!currentUser) {
    return (
      <AuthScreen
        onLogin={async (user, profile) => {
          setCurrentUser(user);
          setEmployeeProfile(profile);
          await loadDropdownData();
          checkHSEAdmin();
        }}
      />
    );
  }

  return (
    <SafeAreaView
      style={styles.container}
      edges={['top', 'bottom']}
    >
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.header}>
          <Image
            source={require('./assets/FPL_Logo.png')}
            style={styles.logo}
            resizeMode="contain"
          />

          <View>
            <Text style={styles.company}>
              FATIMA PACKAGING LIMITED
            </Text>
            <Text style={styles.subtitle}>
              SAFETY MANAGEMENT SYSTEM
            </Text>
          </View>
        </View>

        <ScrollView
          style={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          {page === 'Home' && (
            <View>
              <View style={styles.hero}>
                <Text style={styles.heroTitle}>FPL Safety</Text>
                <Text style={styles.heroSubtitle}>
                  See it. Report it. Make it safe.
                </Text>
                <Button
                  title="+ New Observation"
                  onPress={() => setPage('Report')}
                />
              </View>

              {isHSEAdmin && (
                <TouchableOpacity
                  onPress={() => setPage('HSEDashboard')}
                  style={{
                    backgroundColor: '#176B4B',
                    padding: 14,
                    borderRadius: 8,
                    margin: 10
                  }}
                >
                  <Text style={{
                    color: '#FFFFFF',
                    textAlign: 'center',
                    fontWeight: 'bold'
                  }}>
                    HSE Management Dashboard
                  </Text>
                </TouchableOpacity>
              )}

              <View style={styles.stats}>
                <View style={styles.stat}>
                  <Text style={styles.statNumber}>
                    {reports.length}
                  </Text>
                  <Text>My Reports</Text>
                </View>
                <View style={styles.stat}>
                  <Text style={styles.statNumber}>
                    {reports.length}
                  </Text>
                  <Text>Submitted</Text>
                </View>
              </View>

              <Text style={styles.heading}>Quick Actions</Text>

              <Button
                title="Report Unsafe Action"
                onPress={() => {
                  setType('Unsafe Action');
                  setPage('Report');
                }}
              />

              <Button
                title="Report Unsafe Condition"
                onPress={() => {
                  setType('Unsafe Condition');
                  setPage('Report');
                }}
              />

              <Button
                title="View My Reports"
                onPress={() => setPage('Reports')}
              />
            </View>
          )}

          {page === 'Report' && (
            <View>
              <Text style={styles.heading}>
                HSE Observation Card
              </Text>
              <Text style={styles.subtitle}>
                UA / UC / Near Miss Reporting
              </Text>

              <Text style={styles.heading}>Observed Employee</Text>

              <Field
                label="Employee Name"
                value={observedEmployeeName}
                onChangeText={setObservedEmployeeName}
                placeholder="Enter observed employee name"
              />

              <Field
                label="P Number"
                value={observedEmployeePF}
                onChangeText={setObservedEmployeePF}
                placeholder="Enter observed employee PF number"
              />

              <Options
                label="Department"
                values={dbDepartments.map(d => d.name)}
                selected={
                  dbDepartments.find(
                    d => d.id === selectedObservationDepartment
                  )?.name || ''
                }
                onSelect={value => {
                  const item = dbDepartments.find(d => d.name === value);
                  setSelectedObservationDepartment(item?.id || '');
                }}
              />

              <Options
                label="Area Location"
                values={dbLocations.map(l => l.name)}
                selected={
                  dbLocations.find(l => l.id === selectedLocation)?.name || ''
                }
                onSelect={value => {
                  const item = dbLocations.find(l => l.name === value);
                  setSelectedLocation(item?.id || '');
                }}
              />

              <Options
                label="Observation Type"
                values={dbObservationTypes.map(t => t.name)}
                selected={
                  dbObservationTypes.find(t => t.id === selectedType)?.name || ''
                }
                onSelect={value => {
                  const item = dbObservationTypes.find(t => t.name === value);
                  setSelectedType(item?.id || '');
                }}
              />

              <Options
                label="Category"
                values={dbCategories.map(c => c.name)}
                selected={
                  dbCategories.find(c => c.id === selectedCategory)?.name || ''
                }
                onSelect={value => {
                  const item = dbCategories.find(c => c.name === value);
                  setSelectedCategory(item?.id || '');

                  if (value !== 'Any Other') {
                    setOtherCategory('');
                  }
                }}
              />

              {dbCategories.find(c => c.id === selectedCategory)?.name === 'Any Other' && (
                <TextInput
                  style={styles.input}
                  placeholder="Specify Other Category"
                  value={otherCategory}
                  onChangeText={setOtherCategory}
                />
              )}

              <Options
                label="Root Cause"
                values={dbRootCauses.map(r => r.name)}
                selected={
                  dbRootCauses.find(r => r.id === selectedRootCause)?.name || ''
                }
                onSelect={value => {
                  const item = dbRootCauses.find(r => r.name === value);
                  setSelectedRootCause(item?.id || '');

                  if (value !== 'Any Other') {
                    setOtherRootCause('');
                  }
                }}
              />

              {dbRootCauses.find(r => r.id === selectedRootCause)?.name === 'Any Other' && (
                <TextInput
                  style={styles.input}
                  placeholder="Specify Other Root Cause"
                  value={otherRootCause}
                  onChangeText={setOtherRootCause}
                />
              )}

              <Field
                label="Specific Area / Machine"
                value={area}
                onChangeText={setArea}
                placeholder="Enter area or machine"
              />

              <Field
                label="Observation Details"
                value={details}
                onChangeText={setDetails}
                placeholder="Describe the unsafe act or condition..."
                multiline
              />

              <Field
                label="Corrective Actions (Suggested or Done on Spot)"
                value={correctiveActions}
                onChangeText={setCorrectiveActions}
                placeholder="Enter suggested corrective actions or actions taken on the spot..."
                multiline
              />

              <Text style={{
                fontWeight: 'bold',
                marginTop: 15,
                marginBottom: 8
              }}>
                Observation Picture (Optional)
              </Text>

              <TouchableOpacity
                onPress={pickObservationImage}
                style={{
                  backgroundColor: '#176B4B',
                  padding: 12,
                  borderRadius: 8,
                  alignItems: 'center'
                }}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: 'bold' }}>
                  {observationImage ? 'Change Picture' : 'Upload Picture'}
                </Text>
              </TouchableOpacity>

              {observationImage && (
                <View style={{ marginTop: 10 }}>
                  <Image
                    source={{ uri: observationImage.uri }}
                    style={{
                      width: 180,
                      height: 180,
                      borderRadius: 8
                    }}
                    resizeMode="cover"
                  />

                  <TouchableOpacity
                    onPress={() => setObservationImage(null)}
                    style={{ marginTop: 8 }}
                  >
                    <Text style={{ color: 'red', fontWeight: 'bold' }}>
                      Remove Picture
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              <Button
                title="Submit Observation"
                onPress={submit}
              />

              <Button
                title="Cancel"
                onPress={() => setPage('Home')}
              />
            </View>
          )}

          {page === 'Reports' && (
            <View>
              <Text style={styles.heading}>My Reports</Text>

              {reports.length === 0 && (
                <Text style={styles.empty}>
                  No reports submitted yet.
                </Text>
              )}

              {reports.map(r => (
                <View style={styles.report} key={r.id}>
                  <Text style={styles.reportTitle}>
                    Report No: {r.report_no}
                  </Text>

                  <Text>
                    Observation Date: {new Date(r.observed_at).toLocaleDateString()}
                  </Text>

                  <Text style={{ fontWeight: 'bold', marginTop: 10 }}>
                    Area / Machine:
                  </Text>
                  <Text>{r.area || 'Not provided'}</Text>

                  <Text style={{ fontWeight: 'bold', marginTop: 10 }}>
                    Observation Details:
                  </Text>
                  <Text>{r.observed_details || 'Not provided'}</Text>

                  <Text style={{ fontWeight: 'bold', marginTop: 10 }}>
                    Corrective Actions:
                  </Text>
                  <Text>{r.corrective_actions || 'Not provided'}</Text>

                  <Text style={{ fontWeight: 'bold', marginTop: 10 }}>
                    HSE Review Comments:
                  </Text>
                  <Text>{r.review_comments || 'Not provided'}</Text>

                  <Text style={{ fontWeight: 'bold', marginTop: 10 }}>
                    Corrective Action Closure Evidence / Comments:
                  </Text>
                  <Text>{r.closure_evidence || 'Not provided'}</Text>

                  <Text style={[styles.status, { marginTop: 12 }]}>
                    Current Status: {r.status}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {page === 'Profile' && (
            <View>
              <Text style={styles.heading}>
                FPL Employee Profile
              </Text>
              <Text>Fatima Packaging Limited</Text>

              <Text style={styles.subtitle}>
                {employeeProfile?.employee_name}
              </Text>

              <Text style={styles.subtitle}>
                PF Number: {employeeProfile?.pf_number}
              </Text>

              <TouchableOpacity
                onPress={async () => {
                  const { error } = await supabase.auth.signOut();

                  if (error) {
                    alert('Logout failed: ' + error.message);
                    return;
                  }

                  setCurrentUser(null);
                  setEmployeeProfile(null);
                  setIsHSEAdmin(false);
                  setPage('Home');
                }}
                style={{
                  backgroundColor: '#B42318',
                  padding: 14,
                  borderRadius: 8,
                  marginTop: 25
                }}
              >
                <Text style={{
                  color: '#FFFFFF',
                  textAlign: 'center',
                  fontWeight: 'bold'
                }}>
                  Logout
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {page === 'HSEDashboard' && isHSEAdmin && (
            <View style={{ padding: 15 }}>
              <Text style={styles.heading}>
                HSE Management Dashboard
              </Text>

              <Text style={styles.subtitle}>
                Fatima Packaging Limited
              </Text>

              {loadingHSEData ? (
                <Text>Loading HSE Performance...</Text>
              ) : (
                <>
                  <View style={styles.stats}>
                    <View style={styles.stat}>
                      <Text style={styles.statNumber}>
                        {hseObservations.length}
                      </Text>
                      <Text>Total Observations</Text>
                    </View>

                    <View style={styles.stat}>
                      <Text style={styles.statNumber}>
                        {hseObservations.filter(r =>
                          r.observation_type_id === '88b74614-2f82-4249-b568-2e3545ba089f'
                        ).length}
                      </Text>
                      <Text>Unsafe Actions</Text>
                    </View>
                  </View>

                  <View style={[styles.stats, { marginTop: 12 }]}>
                    <View style={styles.stat}>
                      <Text style={styles.statNumber}>
                        {hseObservations.filter(r =>
                          r.observation_type_id === '2f1176a9-77ee-4884-ac91-fc1164f9da4c'
                        ).length}
                      </Text>
                      <Text>Unsafe Conditions</Text>
                    </View>

                    <View style={styles.stat}>
                      <Text style={styles.statNumber}>
                        {hseObservations.filter(r =>
                          r.observation_type_id === '2da0daf0-5e76-4cc5-9445-559008b3b1f9'
                        ).length}
                      </Text>
                      <Text>Near Miss Incidents</Text>
                    </View>
                  </View>
                </>
              )}

              <Text style={styles.heading}>
                All Employee Observations
              </Text>

              {loadingHSEData ? (
                <Text>Loading observations...</Text>
              ) : hseObservations.length === 0 ? (
                <Text style={styles.empty}>
                  No employee observations found.
                </Text>
              ) : (
                hseObservations.map(r => (
                  <View style={styles.report} key={r.id}>
                    <Text style={styles.reportTitle}>
                      Report No: {r.report_no}
                    </Text>

                    <Text>
                      Employee: {r.profiles?.employee_name || r.employee_name || 'N/A'}
                    </Text>

                    <Text>
                      PF Number: {r.profiles?.pf_number || r.pf_number || 'N/A'}
                    </Text>

                    <Text>
                      Date: {r.observed_at
                        ? new Date(r.observed_at).toLocaleDateString()
                        : 'N/A'}
                    </Text>

                    <Text>
                      Employee Department: {r.employee_departments?.name || 'N/A'}
                    </Text>

                    <Text>
                      Observation Department: {r.departments?.name || 'N/A'}
                    </Text>

                    <Text>
                      Location: {r.locations?.name || 'N/A'}
                    </Text>

                    <Text>
                      Type: {r.observation_types?.name || 'N/A'}
                    </Text>

                    <Text>
                      Category: {r.other_category?.trim()
                        ? `${r.observation_categories?.name || 'Other'} - ${r.other_category}`
                        : r.observation_categories?.name || 'N/A'}
                    </Text>

                    <Text>
                      Root Cause: {r.other_root_cause?.trim()
                        ? `${r.root_causes?.name || 'Other'} - ${r.other_root_cause}`
                        : r.root_causes?.name || 'N/A'}
                    </Text>

                    <Text>
                      Area / Machine: {r.area || 'N/A'}
                    </Text>

                    <Text style={{ fontWeight: 'bold', marginTop: 8 }}>
                      Observation Details:
                    </Text>
                    <Text>{r.observed_details || 'N/A'}</Text>

                    <TouchableOpacity
                      onPress={() => viewObservationPhoto(r.id)}
                      style={{
                        backgroundColor: '#176B4B',
                        padding: 10,
                        borderRadius: 8,
                        marginTop: 10
                      }}
                    >
                      <Text style={{
                        color: '#FFFFFF',
                        textAlign: 'center',
                        fontWeight: 'bold'
                      }}>
                        View Observation Photo
                      </Text>
                    </TouchableOpacity>

                    {observationPhotos[r.id] && (
                      <Image
                        source={{ uri: observationPhotos[r.id] }}
                        style={{
                          width: 220,
                          height: 220,
                          marginTop: 10,
                          borderRadius: 8
                        }}
                        resizeMode="contain"
                      />
                    )}

                    <Text style={{ fontWeight: 'bold', marginTop: 8 }}>
                      Corrective Actions:
                    </Text>
                    <Text>{r.corrective_actions || 'Not provided'}</Text>

                    <Text style={{ fontWeight: 'bold', marginTop: 12 }}>
                      HSE Review Comments:
                    </Text>

                    <TextInput
                      placeholder="Enter HSE review comments..."
                      value={reviewComments[r.id] ?? r.review_comments ?? ''}
                      onChangeText={text =>
                        setReviewComments(prev => ({
                          ...prev,
                          [r.id]: text
                        }))
                      }
                      multiline
                      style={{
                        borderWidth: 1,
                        borderColor: '#CCCCCC',
                        borderRadius: 8,
                        padding: 10,
                        minHeight: 80,
                        textAlignVertical: 'top',
                        marginTop: 8
                      }}
                    />

                    <TouchableOpacity
                      onPress={() => saveReviewComment(r.id)}
                      style={{
                        backgroundColor: '#176B4B',
                        padding: 12,
                        borderRadius: 8,
                        marginTop: 10
                      }}
                    >
                      <Text style={{
                        color: '#FFFFFF',
                        textAlign: 'center',
                        fontWeight: 'bold'
                      }}>
                        Save HSE Review Comment
                      </Text>
                    </TouchableOpacity>

                    <Text style={{ fontWeight: 'bold', marginTop: 15 }}>
                      Corrective Action Closure Evidence:
                    </Text>

                    <TextInput
                      placeholder="Enter closure evidence and verification details..."
                      value={closureEvidence[r.id] ?? r.closure_evidence ?? ''}
                      onChangeText={text =>
                        setClosureEvidence(prev => ({
                          ...prev,
                          [r.id]: text
                        }))
                      }
                      multiline
                      style={{
                        borderWidth: 1,
                        borderColor: '#CCCCCC',
                        borderRadius: 8,
                        padding: 10,
                        minHeight: 80,
                        textAlignVertical: 'top',
                        marginTop: 8
                      }}
                    />

                    <TouchableOpacity
                      onPress={() => closeObservation(r.id)}
                      style={{
                        backgroundColor: '#176B4B',
                        padding: 12,
                        borderRadius: 8,
                        marginTop: 10
                      }}
                    >
                      <Text style={{
                        color: '#FFFFFF',
                        textAlign: 'center',
                        fontWeight: 'bold'
                      }}>
                        Verify & Close Corrective Action
                      </Text>
                    </TouchableOpacity>

                    <Text style={styles.status}>
                      Current Status: {r.status || 'Submitted'}
                    </Text>

                    <Text style={{ fontWeight: 'bold', marginTop: 12 }}>
                      Update Report Status:
                    </Text>

                    {['Under Review', 'Action in Progress', 'Closed'].map(status => (
                      <TouchableOpacity
                        key={status}
                        onPress={() => updateObservationStatus(r.id, status)}
                        style={{
                          backgroundColor: r.status === status ? '#176B4B' : '#FFFFFF',
                          borderWidth: 1,
                          borderColor: '#176B4B',
                          padding: 10,
                          borderRadius: 8,
                          marginTop: 8
                        }}
                      >
                        <Text style={{
                          color: r.status === status ? '#FFFFFF' : '#176B4B',
                          textAlign: 'center',
                          fontWeight: 'bold'
                        }}>
                          {status}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                ))
              )}

              {[
                'Production',
                'Maintenance',
                'Admin',
                'Store & Finance',
                'Electrical',
                'Quality Control',
                'HSE'
              ].map(dept => {
                const count = hseObservations.filter(
                  r => r.departments?.name === dept
                ).length;

                return (
                  <View
                    key={dept}
                    style={{
                      backgroundColor: '#FFFFFF',
                      padding: 14,
                      borderRadius: 10,
                      marginBottom: 10
                    }}
                  >
                    <View style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}>
                      <Text style={{ fontWeight: 'bold' }}>
                        {dept}
                      </Text>

                      <Text style={{
                        color: '#176B4B',
                        fontWeight: 'bold',
                        fontSize: 18
                      }}>
                        {count}
                      </Text>
                    </View>

                    <View style={{
                      height: 9,
                      backgroundColor: '#E5EAE7',
                      borderRadius: 10,
                      marginTop: 10,
                      overflow: 'hidden'
                    }}>
                      <View style={{
                        height: 9,
                        width: hseObservations.length > 0
                          ? `${(count / hseObservations.length) * 100}%`
                          : '0%',
                        backgroundColor: '#176B4B',
                        borderRadius: 10
                      }} />
                    </View>
                  </View>
                );
              })}

              <Text style={styles.heading}>
                Department-wise HSE Action Tracking
              </Text>

              {[
                'Production',
                'Maintenance',
                'Admin',
                'Store & Finance',
                'Electrical',
                'Quality Control',
                'HSE'
              ].map(dept => {
                const deptReports = hseObservations.filter(
                  r => r.departments?.name === dept
                );

                const total = deptReports.length;

                const submitted = deptReports.filter(
                  r => !r.status || r.status === 'Submitted'
                ).length;

                const underReview = deptReports.filter(
                  r => r.status === 'Under Review'
                ).length;

                const inProgress = deptReports.filter(
                  r => r.status === 'Action in Progress'
                ).length;

                const closed = deptReports.filter(
                  r => r.status === 'Closed'
                ).length;

                const closureRate = total > 0
                  ? Math.round((closed / total) * 100)
                  : 0;

                return (
                  <View
                    key={dept}
                    style={{
                      backgroundColor: '#FFFFFF',
                      padding: 15,
                      borderRadius: 10,
                      marginBottom: 12
                    }}
                  >
                    <Text style={{
                      fontSize: 16,
                      fontWeight: 'bold',
                      color: '#176B4B'
                    }}>
                      {dept}
                    </Text>

                    <Text style={{ marginTop: 8 }}>
                      Total Observations: {total}
                    </Text>

                    <Text>Submitted / Pending: {submitted}</Text>
                    <Text>Under Review: {underReview}</Text>
                    <Text>Action in Progress: {inProgress}</Text>
                    <Text>Closed: {closed}</Text>

                    <Text style={{
                      fontWeight: 'bold',
                      color: '#176B4B',
                      marginTop: 10
                    }}>
                      Closure Rate: {closureRate}%
                    </Text>

                    <View style={{
                      height: 10,
                      backgroundColor: '#E5EAE7',
                      borderRadius: 10,
                      marginTop: 8,
                      overflow: 'hidden'
                    }}>
                      <View style={{
                        height: 10,
                        width: `${closureRate}%`,
                        backgroundColor: '#176B4B',
                        borderRadius: 10
                      }} />
                    </View>
                  </View>
                );
              })}

              <Text style={styles.heading}>
                Monthly HSE Performance
              </Text>

              {(() => {
                const monthlyData = Object.values(
                  hseObservations.reduce((acc, r) => {
                    if (!r.observed_at) return acc;

                    const date = new Date(r.observed_at);
                    const key = `${date.getFullYear()}-${String(
                      date.getMonth() + 1
                    ).padStart(2, '0')}`;

                    if (!acc[key]) {
                      acc[key] = {
                        key,
                        month: date.toLocaleDateString('en-US', {
                          month: 'short',
                          year: 'numeric'
                        }),
                        total: 0,
                        unsafeActions: 0,
                        unsafeConditions: 0,
                        nearMisses: 0
                      };
                    }

                    acc[key].total++;

                    if (r.observation_type_id === '88b74614-2f82-4249-b568-2e3545ba089f') {
                      acc[key].unsafeActions++;
                    }

                    if (r.observation_type_id === '2f1176a9-77ee-4884-ac91-fc1164f9da4c') {
                      acc[key].unsafeConditions++;
                    }

                    if (r.observation_type_id === '2da0daf0-5e76-4cc5-9445-559008b3b1f9') {
                      acc[key].nearMisses++;
                    }

                    return acc;
                  }, {})
                ).sort((a, b) => a.key.localeCompare(b.key));

                const maxCount = Math.max(
                  1,
                  ...monthlyData.map(m => m.total)
                );

                return (
                  <View>
                    {monthlyData.length === 0 ? (
                      <Text style={styles.empty}>
                        No monthly performance data available.
                      </Text>
                    ) : (
                      monthlyData.map(m => (
                        <View
                          key={m.key}
                          style={{
                            backgroundColor: '#FFFFFF',
                            padding: 14,
                            borderRadius: 10,
                            marginBottom: 12
                          }}
                        >
                          <View style={{
                            flexDirection: 'row',
                            justifyContent: 'space-between'
                          }}>
                            <Text style={{ fontWeight: 'bold' }}>
                              {m.month}
                            </Text>

                            <Text style={{
                              color: '#176B4B',
                              fontWeight: 'bold',
                              fontSize: 18
                            }}>
                              {m.total}
                            </Text>
                          </View>

                          <View style={{
                            height: 12,
                            backgroundColor: '#E5EAE7',
                            borderRadius: 10,
                            marginTop: 10,
                            overflow: 'hidden'
                          }}>
                            <View style={{
                              height: 12,
                              width: `${(m.total / maxCount) * 100}%`,
                              backgroundColor: '#176B4B',
                              borderRadius: 10
                            }} />
                          </View>

                          <Text style={{ marginTop: 10 }}>
                            Unsafe Actions: {m.unsafeActions}
                          </Text>

                          <Text>
                            Unsafe Conditions: {m.unsafeConditions}
                          </Text>

                          <Text>
                            Near Miss Incidents: {m.nearMisses}
                          </Text>
                        </View>
                      ))
                    )}
                  </View>
                );
              })()}

              <Text style={styles.heading}>
                Top Reporting Employee
              </Text>

              {(() => {
                const monthOptions = [
                  'All',
                  ...Array.from(new Set(
                    hseObservations
                      .filter(r => r.observed_at)
                      .map(r => {
                        const d = new Date(r.observed_at);
                        return `${d.getFullYear()}-${String(
                          d.getMonth() + 1
                        ).padStart(2, '0')}`;
                      })
                  )).sort().reverse()
                ];

                const filteredReports = hseObservations.filter(r => {
                  if (selectedTopMonth === 'All') return true;
                  if (!r.observed_at) return false;

                  const d = new Date(r.observed_at);
                  const key = `${d.getFullYear()}-${String(
                    d.getMonth() + 1
                  ).padStart(2, '0')}`;

                  return key === selectedTopMonth;
                });

                const employeeCounts = Object.values(
                  filteredReports.reduce((acc, r) => {
                    const id = r.reporter_id || r.pf_number || r.employee_name;

                    if (!id) return acc;

                    if (!acc[id]) {
                      acc[id] = {
                        id,
                        name: r.profiles?.employee_name || r.employee_name || 'N/A',
                        pf: r.profiles?.pf_number || r.pf_number || 'N/A',
                        department: r.employee_departments?.name || 'N/A',
                        count: 0
                      };
                    }

                    acc[id].count++;
                    return acc;
                  }, {})
                ).sort((a, b) => b.count - a.count);

                const topCount = employeeCounts.length
                  ? employeeCounts[0].count
                  : 0;

                const topEmployees = employeeCounts.filter(
                  e => e.count === topCount
                );

                return (
                  <View>
                    <Text style={{ fontWeight: 'bold', marginBottom: 10 }}>
                      Select Month:
                    </Text>

                    <View style={{
                      flexDirection: 'row',
                      flexWrap: 'wrap',
                      gap: 8,
                      marginBottom: 15
                    }}>
                      {monthOptions.map(month => (
                        <TouchableOpacity
                          key={month}
                          onPress={() => setSelectedTopMonth(month)}
                          style={{
                            backgroundColor:
                              selectedTopMonth === month ? '#176B4B' : '#FFFFFF',
                            borderWidth: 1,
                            borderColor: '#176B4B',
                            padding: 9,
                            borderRadius: 8
                          }}
                        >
                          <Text style={{
                            color: selectedTopMonth === month ? '#FFFFFF' : '#176B4B',
                            fontWeight: 'bold'
                          }}>
                            {month === 'All'
                              ? 'All Months'
                              : new Date(month + '-01T12:00:00').toLocaleDateString(
                                  'en-US',
                                  { month: 'short', year: 'numeric' }
                                )}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    {topEmployees.length === 0 ? (
                      <Text style={styles.empty}>
                        No employee reports found for this period.
                      </Text>
                    ) : (
                      topEmployees.map(employee => (
                        <View
                          key={employee.id}
                          style={{
                            backgroundColor: '#FFFFFF',
                            padding: 16,
                            borderRadius: 12,
                            marginBottom: 12,
                            borderLeftWidth: 5,
                            borderLeftColor: '#176B4B'
                          }}
                        >
                          <Text style={{
                            fontSize: 16,
                            fontWeight: 'bold',
                            color: '#176B4B'
                          }}>
                            Top Reporting Employee
                          </Text>

                          <Text style={{ marginTop: 10 }}>
                            Employee: {employee.name}
                          </Text>

                          <Text>PF Number: {employee.pf}</Text>

                          <Text>Department: {employee.department}</Text>

                          <Text style={{
                            fontSize: 22,
                            fontWeight: 'bold',
                            color: '#176B4B',
                            marginTop: 10
                          }}>
                            Reports: {employee.count}
                          </Text>
                        </View>
                      ))
                    )}
                  </View>
                );
              })()}

              <TouchableOpacity
                onPress={() => setPage('Home')}
                style={{
                  backgroundColor: '#176B4B',
                  padding: 14,
                  borderRadius: 8,
                  marginTop: 20
                }}
              >
                <Text style={{
                  color: '#FFFFFF',
                  textAlign: 'center',
                  fontWeight: 'bold'
                }}>
                  Back to Home
                </Text>
              </TouchableOpacity>

              <Text style={styles.heading}>
                Pending User Approvals
              </Text>

              {loadingEmployees ? (
                <Text>Loading pending approvals...</Text>
              ) : employeeProfiles.filter(employee =>
                !employee.approval_status ||
                employee.approval_status === 'Pending'
              ).length === 0 ? (
                <Text style={styles.empty}>
                  No pending user approvals.
                </Text>
              ) : (
                employeeProfiles
                  .filter(employee =>
                    !employee.approval_status ||
                    employee.approval_status === 'Pending'
                  )
                  .map(employee => (
                    <View
                      key={employee.id}
                      style={{
                        backgroundColor: '#FFFFFF',
                        padding: 15,
                        borderRadius: 10,
                        marginBottom: 12
                      }}
                    >
                      <Text style={{
                        fontWeight: 'bold',
                        fontSize: 16,
                        color: '#176B4B'
                      }}>
                        {employee.employee_name || 'N/A'}
                      </Text>

                      <Text>PF Number: {employee.pf_number || 'N/A'}</Text>
                      <Text>Department: {employee.departments?.name || 'N/A'}</Text>
                      <Text>Approval: Pending</Text>

                      <TouchableOpacity
                        onPress={() => updateEmployeeAccount(employee.id, {
                          approval_status: 'Approved',
                          active: true
                        })}
                        style={{
                          backgroundColor: '#176B4B',
                          padding: 11,
                          borderRadius: 8,
                          marginTop: 10
                        }}
                      >
                        <Text style={{
                          color: '#FFFFFF',
                          textAlign: 'center',
                          fontWeight: 'bold'
                        }}>
                          Approve Employee
                        </Text>
                      </TouchableOpacity>
                    </View>
                  ))
              )}

              <Text style={styles.heading}>
                Employee Account Management
              </Text>

              {loadingEmployees ? (
                <Text>Loading employee accounts...</Text>
              ) : employeeProfiles.length === 0 ? (
                <Text style={styles.empty}>
                  No employee accounts found.
                </Text>
              ) : (
                employeeProfiles.map(employee => (
                  <View
                    key={employee.id}
                    style={{
                      backgroundColor: '#FFFFFF',
                      padding: 15,
                      borderRadius: 10,
                      marginBottom: 12
                    }}
                  >
                    <Text style={{
                      fontWeight: 'bold',
                      fontSize: 16,
                      color: '#176B4B'
                    }}>
                      {employee.employee_name || 'N/A'}
                    </Text>

                    <Text>PF Number: {employee.pf_number || 'N/A'}</Text>
                    <Text>Department: {employee.departments?.name || 'N/A'}</Text>
                    <Text>Role: {employee.role || 'N/A'}</Text>
                    <Text>Approval: {employee.approval_status || 'Pending'}</Text>
                    <Text>Account: {employee.active ? 'Active' : 'Inactive'}</Text>

                    {employee.role !== 'hse_admin' && (
                      <>
                        {employee.approval_status !== 'Approved' && (
                          <TouchableOpacity
                            onPress={() => updateEmployeeAccount(employee.id, {
                              approval_status: 'Approved',
                              active: true
                            })}
                            style={{
                              backgroundColor: '#176B4B',
                              padding: 11,
                              borderRadius: 8,
                              marginTop: 10
                            }}
                          >
                            <Text style={{
                              color: '#FFFFFF',
                              textAlign: 'center',
                              fontWeight: 'bold'
                            }}>
                              Approve Employee
                            </Text>
                          </TouchableOpacity>
                        )}

                        {employee.approval_status === 'Approved' && (
                          <TouchableOpacity
                            onPress={() => updateEmployeeAccount(employee.id, {
                              active: !employee.active
                            })}
                            style={{
                              backgroundColor: employee.active ? '#B42318' : '#176B4B',
                              padding: 11,
                              borderRadius: 8,
                              marginTop: 10
                            }}
                          >
                            <Text style={{
                              color: '#FFFFFF',
                              textAlign: 'center',
                              fontWeight: 'bold'
                            }}>
                              {employee.active ? 'Deactivate Account' : 'Activate Account'}
                            </Text>
                          </TouchableOpacity>
                        )}
                      </>
                    )}
                  </View>
                ))
              )}
            </View>
          )}
        </ScrollView>

        <View style={styles.navigation}>
          {['Home', 'Report', 'Reports', 'Profile'].map(item => (
            <TouchableOpacity
              key={item}
              onPress={() => setPage(item)}
            >
              <Text style={{
                color: page === item ? GREEN : '#777',
                fontWeight: 'bold',
                fontSize: 12
              }}>
                {item}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F8F6'
  },

  header: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12
  },

  logo: {
    width: 76,
    height: 76,
    resizeMode: 'contain'
  },

  company: {
    fontWeight: 'bold',
    fontSize: 12
  },

  subtitle: {
    color: '#777',
    fontSize: 11,
    marginTop: 4
  },

  content: {
    flex: 1,
    padding: 16
  },

  hero: {
    backgroundColor: '#123D32',
    padding: 22,
    borderRadius: 16,
    marginBottom: 18
  },

  heroTitle: {
    color: 'white',
    fontSize: 28,
    fontWeight: 'bold'
  },

  heroSubtitle: {
    color: '#D8E9DF',
    marginVertical: 10
  },

  button: {
    backgroundColor: GREEN,
    padding: 14,
    borderRadius: 10,
    marginTop: 10,
    alignItems: 'center'
  },

  buttonText: {
    color: 'white',
    fontWeight: 'bold'
  },

  stats: {
    flexDirection: 'row',
    gap: 12
  },

  stat: {
    flex: 1,
    backgroundColor: 'white',
    padding: 18,
    borderRadius: 12
  },

  statNumber: {
    fontSize: 26,
    fontWeight: 'bold',
    color: GREEN
  },

  heading: {
    fontSize: 21,
    fontWeight: 'bold',
    marginTop: 18,
    marginBottom: 12,
    color: '#173D30'
  },

  field: {
    marginTop: 14
  },

  label: {
    fontWeight: 'bold',
    marginBottom: 7
  },

  input: {
    backgroundColor: 'white',
    borderWidth: 1,
    borderColor: '#DCE5DF',
    borderRadius: 9,
    padding: 12,
    minHeight: 45
  },

  options: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7
  },

  option: {
    borderWidth: 1,
    borderColor: GREEN,
    padding: 9,
    borderRadius: 8,
    backgroundColor: 'white'
  },

  selected: {
    backgroundColor: GREEN
  },

  navigation: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingTop: 12,
    paddingBottom: 12,
    backgroundColor: 'white'
  },

  empty: {
    color: '#777',
    marginTop: 20
  },

  report: {
    backgroundColor: 'white',
    padding: 14,
    borderRadius: 12,
    marginBottom: 12
  },

  reportTitle: {
    fontWeight: 'bold',
    fontSize: 16,
    color: GREEN
  },

  status: {
    color: GREEN,
    fontWeight: 'bold',
    marginTop: 8
  }
});
export default function App() {
  return (
    <SafeAreaProvider>
      <MainApp />
    </SafeAreaProvider>
  );
}
